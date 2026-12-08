import { Controller, Get, UseGuards } from '@nestjs/common';
import { Public } from '@nestjs/authentication';

import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { CronSecretGuard } from '../../../../shared/presentation/http/cron-secret.guard';
import { DispatchPendingDeliveriesUseCase } from '../../application/use-cases/dispatch-pending-deliveries/dispatch-pending-deliveries.use-case';
import type { DispatchPendingDeliveriesOutput } from '../../application/use-cases/dispatch-pending-deliveries/dispatch-pending-deliveries.output';

@Controller('api/cron/notifications')
export class NotificationCronController {
  constructor(
    private readonly dispatchPendingDeliveries: DispatchPendingDeliveriesUseCase,
    private readonly logger: Logger,
  ) {}

  @Public()
  @UseGuards(CronSecretGuard)
  @Get()
  async dispatch(): Promise<DispatchPendingDeliveriesOutput> {
    const result = await this.dispatchPendingDeliveries.execute();
    this.logger.info(result, 'cron.notifications');
    return result;
  }
}
