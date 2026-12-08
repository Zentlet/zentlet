import { Injectable } from '@nestjs/common';
import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { NotificationChannelRegistry } from '../../../domain/notification-channel/notification-channel-registry';
import type { ClaimedDelivery } from '../../../domain/notification-delivery/notification-delivery';
import { NotificationDeliveryRepository } from '../../../domain/notification-delivery/notification-delivery.repository';
import { CLAIM_LEASE_MS, resolveDeliveryOutcome } from '../../rules/notification-retry.rules';
import type { DispatchPendingDeliveriesInput } from './dispatch-pending-deliveries.input';
import type { DispatchPendingDeliveriesOutput } from './dispatch-pending-deliveries.output';

const DEFAULT_BATCH = 50;

type DispatchResult = 'sent' | 'retried' | 'failed' | 'already-claimed' | 'errored';

@Injectable()
export class DispatchPendingDeliveriesUseCase {
  constructor(
    private readonly deliveryRepository: NotificationDeliveryRepository,
    private readonly channelRegistry: NotificationChannelRegistry,
    private readonly logger: Logger,
  ) {}

  async execute(input: DispatchPendingDeliveriesInput = {}): Promise<DispatchPendingDeliveriesOutput> {
    const dueIds = await this.deliveryRepository.findDueIds(new Date(), input.limit ?? DEFAULT_BATCH);
    return this.dispatch(dueIds);
  }

  async dispatch(deliveryIds: string[]): Promise<DispatchPendingDeliveriesOutput> {
    const results = await Promise.all(deliveryIds.map((id) => this.dispatchOne(id)));

    return {
      processed: deliveryIds.length,
      sent: results.filter((result) => result === 'sent').length,
      retried: results.filter((result) => result === 'retried').length,
      failed: results.filter((result) => result === 'failed').length,
    };
  }

  // A delivery's own repository/channel errors must stay scoped to that
  // delivery: Promise.all over the whole batch means one rejected promise
  // here would abort every other delivery's result and bubble an unmapped
  // infra error to the caller. The claimed lease already makes an errored
  // delivery self-healing (it becomes due again once the lease expires), so
  // swallowing here is safe — not just "report done" ceremony.
  private async dispatchOne(id: string): Promise<DispatchResult> {
    try {
      return await this.claimAndSend(id);
    } catch (error) {
      this.logger.error({ err: error, deliveryId: id }, 'notification.dispatch_errored');
      return 'errored';
    }
  }

  private async claimAndSend(id: string): Promise<DispatchResult> {
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + CLAIM_LEASE_MS);

    const delivery = await this.deliveryRepository.claim(id, now, leaseUntil);
    const claimedByAnotherWorker = delivery === null;
    if (claimedByAnotherWorker) {
      return 'already-claimed';
    }

    if (!this.channelRegistry.isKnown(delivery.channel)) {
      // An unknown channel is a configuration defect, not a transient send
      // failure: surface it loudly and give up immediately, no retry.
      this.logger.error({ deliveryId: id, channel: delivery.channel }, 'notification.unknown_channel');
      await this.deliveryRepository.saveOutcome(id, { status: 'failed' });
      return 'failed';
    }

    const isSent = await this.send(delivery);
    const outcome = resolveDeliveryOutcome(isSent, delivery.attempts, now);
    await this.deliveryRepository.saveOutcome(id, outcome);

    if (isSent) {
      return 'sent';
    }
    this.logger.warn({ deliveryId: id, channel: delivery.channel, attempts: delivery.attempts }, 'notification.delivery_failed');
    return outcome.status === 'failed' ? 'failed' : 'retried';
  }

  private async send(delivery: ClaimedDelivery): Promise<boolean> {
    const channel = this.channelRegistry.get(delivery.channel);
    try {
      return await channel.send(delivery.notification, delivery.recipient);
    } catch (error) {
      this.logger.error({ err: error, channel: delivery.channel }, 'notification.send_failed');
      return false;
    }
  }
}
