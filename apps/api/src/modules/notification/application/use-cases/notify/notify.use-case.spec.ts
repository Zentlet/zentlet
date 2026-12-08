import { describe, expect, it } from 'vitest';

import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import { FakeNotificationChannel } from '../../../infrastructure/notification-channel/fake-notification-channel';
import { FakeNotificationChannelRegistry } from '../../../infrastructure/notification-channel/fake-notification-channel-registry';
import { InMemoryNotificationChannelFlags } from '../../../infrastructure/notification-channel/in-memory-notification-channel-flags';
import { InMemoryNotificationDeliveryRepository } from '../../../infrastructure/notification-delivery/in-memory-notification-delivery.repository';
import { InMemoryNotificationRepository } from '../../../infrastructure/notification/in-memory-notification.repository';
import { DispatchPendingDeliveriesUseCase } from '../dispatch-pending-deliveries/dispatch-pending-deliveries.use-case';
import type { NotifyInput } from './notify.input';
import { NotifyUseCase } from './notify.use-case';

function setup() {
  const notifications = new InMemoryNotificationRepository();
  const deliveries = new InMemoryNotificationDeliveryRepository(notifications);
  const channelFlags = new InMemoryNotificationChannelFlags();
  const emailChannel = new FakeNotificationChannel('email');
  const registry = new FakeNotificationChannelRegistry();
  registry.register(emailChannel);
  const logger = new FakeLogger();
  const dispatcher = new DispatchPendingDeliveriesUseCase(deliveries, registry, logger);
  const useCase = new NotifyUseCase(notifications, deliveries, channelFlags, dispatcher, logger);
  return { notifications, deliveries, channelFlags, emailChannel, useCase };
}

const budgetNotice: NotifyInput = {
  userId: 'user-1',
  type: 'budget.exceeded',
  data: { budgetId: 'budget-1', spent: 120, limit: 100 },
  dedupeKey: 'budget:budget-1:2026-09-01:exceeded',
};

describe('NotifyUseCase', () => {
  it('stores the notification and delivers it by email right away when the user has the email channel on', async () => {
    const { useCase, notifications, channelFlags, emailChannel } = setup();
    channelFlags.enable('user-1', 'email');

    const result = await useCase.execute(budgetNotice);

    expect(result).toMatchObject({ status: 'created', deliveryIds: [expect.any(String)] });
    expect(await notifications.findLatest('user-1', 10)).toMatchObject([
      { userId: 'user-1', type: 'budget.exceeded', dedupeKey: budgetNotice.dedupeKey, data: budgetNotice.data },
    ]);
    expect(emailChannel.send).toHaveBeenCalledTimes(1);
    expect(emailChannel.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'budget.exceeded', userId: 'user-1' }),
      expect.objectContaining({ email: expect.any(String) }),
    );
  });

  it('stores the notification without any delivery when the email channel is off for the user', async () => {
    const { useCase, notifications, channelFlags, emailChannel } = setup();
    channelFlags.enable('user-2', 'email');

    const result = await useCase.execute(budgetNotice);

    expect(result).toMatchObject({ status: 'created', deliveryIds: [] });
    expect(await notifications.findLatest('user-1', 10)).toHaveLength(1);
    expect(emailChannel.send).not.toHaveBeenCalled();
  });

  it('never delivers a member-joined notification through a channel', async () => {
    const { useCase, channelFlags, emailChannel } = setup();
    channelFlags.enable('owner-1', 'email');

    const result = await useCase.execute({
      userId: 'owner-1',
      type: 'list.joined',
      data: { listId: 'list-1', listName: 'Casa', memberName: 'Ana' },
      dedupeKey: 'list.joined:list-1:1',
    });

    expect(result).toMatchObject({ status: 'created', deliveryIds: [] });
    expect(emailChannel.send).not.toHaveBeenCalled();
  });

  it('does not notify twice for the same user and dedupe key', async () => {
    const { useCase, deliveries, channelFlags, emailChannel } = setup();
    channelFlags.enable('user-1', 'email');

    await useCase.execute(budgetNotice);
    const second = await useCase.execute(budgetNotice);

    expect(second).toEqual({ status: 'duplicate' });
    expect(emailChannel.send).toHaveBeenCalledTimes(1);
    expect(await deliveries.findDueIds(new Date(), 10)).toEqual([]);
  });

  it('allows several notifications with no dedupe key for the same user', async () => {
    const { useCase, notifications } = setup();

    await useCase.execute({ ...budgetNotice, dedupeKey: null });
    await useCase.execute({ ...budgetNotice, dedupeKey: null });

    expect(await notifications.findLatest('user-1', 10)).toHaveLength(2);
  });

  it('keeps the stored notification when the immediate delivery fails, leaving it to the retry cron', async () => {
    const { useCase, notifications, deliveries, channelFlags, emailChannel } = setup();
    channelFlags.enable('user-1', 'email');
    emailChannel.send.mockResolvedValueOnce(false);

    const result = await useCase.execute(budgetNotice);

    expect(result.status).toBe('created');
    expect(await notifications.findLatest('user-1', 10)).toHaveLength(1);
    const retryAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    expect(await deliveries.findDueIds(retryAt, 10)).toHaveLength(1);
  });
});
