import { Module } from '@nestjs/common';

import { RunCleanupUseCase } from './application/use-cases/run-cleanup/run-cleanup.use-case';
import { RetentionRepository } from './domain/retention.repository';
import { PrismaRetentionRepository } from './infrastructure/prisma-retention.repository';
import { MaintenanceCronController } from './presentation/http/maintenance-cron.controller';

@Module({
  controllers: [MaintenanceCronController],
  providers: [RunCleanupUseCase, { provide: RetentionRepository, useClass: PrismaRetentionRepository }],
})
export class MaintenanceModule {}
