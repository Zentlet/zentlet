import { timingSafeEqual } from 'node:crypto';
import { Controller, Get, Headers, HttpException, HttpStatus, Res, UnauthorizedException } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';

import { RateLimitService } from '../shared/infrastructure/rate-limit/rate-limit.service';
import { type CheckResult, HealthChecks } from './health-checks';

const REPORTS_PER_MINUTE = 10;
const MINUTE_SECONDS = 60;

function isHealthToken(authorizationHeader: string, expectedToken: string | undefined): boolean {
  const givenToken = authorizationHeader.replace(/^Bearer\s+/i, '');
  if (!expectedToken || !givenToken) {
    return false;
  }
  const given = Buffer.from(givenToken);
  const expected = Buffer.from(expectedToken);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function overallStatus(checks: CheckResult[], isDatabaseUp: boolean): 'ok' | 'degraded' | 'down' {
  if (!isDatabaseUp) {
    return 'down';
  }
  return checks.some((check) => check.status === 'error') ? 'degraded' : 'ok';
}

@Public()
@Controller('api/health')
export class HealthReportController {
  constructor(
    private readonly healthChecks: HealthChecks,
    private readonly rateLimitService: RateLimitService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  async report(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (authorizationHeader === undefined) {
      return this.uptime(response);
    }
    if (!isHealthToken(authorizationHeader, this.config.get<string>('HEALTH_TOKEN'))) {
      throw new UnauthorizedException({ message: 'Invalid health token' });
    }

    const { allowed } = await this.rateLimitService.hit('health:report', REPORTS_PER_MINUTE, MINUTE_SECONDS * 1000);
    if (!allowed) {
      response.setHeader('Retry-After', String(MINUTE_SECONDS));
      throw new HttpException({ message: 'Too many requests' }, HttpStatus.TOO_MANY_REQUESTS);
    }

    const checks = await this.healthChecks.runAll();
    const isDatabaseUp = checks.find((check) => check.id === 'database')?.status === 'ok';
    response.setHeader('Cache-Control', 'no-store');
    response.status(isDatabaseUp ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return { status: overallStatus(checks, isDatabaseUp), checkedAt: new Date().toISOString(), checks };
  }

  private async uptime(response: Response) {
    const database = await this.healthChecks.runDatabaseCheck();
    const isUp = database.status === 'ok';
    response.setHeader('Cache-Control', 'no-store');
    response.status(isUp ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return { status: isUp ? 'ok' : 'down', checkedAt: new Date().toISOString() };
  }
}
