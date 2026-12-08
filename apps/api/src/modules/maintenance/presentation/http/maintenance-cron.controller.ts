import { Controller, Get, HttpException, HttpStatus, UseGuards } from '@nestjs/common';
import { Public } from '@nestjs/authentication';

import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { CronSecretGuard } from '../../../../shared/presentation/http/cron-secret.guard';
import type { RunCleanupOutput } from '../../application/use-cases/run-cleanup/run-cleanup.output';
import { RunCleanupUseCase } from '../../application/use-cases/run-cleanup/run-cleanup.use-case';

@Controller('api/cron/cleanup')
export class MaintenanceCronController {
  constructor(
    private readonly runCleanup: RunCleanupUseCase,
    private readonly logger: Logger,
  ) {}

  @Public()
  @UseGuards(CronSecretGuard)
  @Get()
  async cleanup(): Promise<RunCleanupOutput> {
    try {
      return await this.runCleanup.execute();
    } catch (error) {
      this.logger.error({ err: error }, 'cron.cleanup_failed');
      throw new HttpException({ message: 'Error running cleanup' }, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }
}
