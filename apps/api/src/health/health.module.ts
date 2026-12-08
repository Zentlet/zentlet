import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';

import { HealthChecks } from './health-checks';
import { HealthReportController } from './health-report.controller';
import { HealthController } from './health.controller';

@Module({
  imports: [TerminusModule],
  controllers: [HealthController, HealthReportController],
  providers: [HealthChecks],
})
export class HealthModule {}
