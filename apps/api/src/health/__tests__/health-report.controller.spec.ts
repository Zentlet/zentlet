import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { RateLimitService } from '../../shared/infrastructure/rate-limit/rate-limit.service';
import { buildHttpTestApp, type HttpTestApp } from '../../shared/testing/http-test-app';
import type { CheckResult } from '../health-checks';
import { HealthChecks } from '../health-checks';
import { HealthReportController } from '../health-report.controller';

const HEALTH_TOKEN = 'health-token-for-tests';

class FakeHealthChecks {
  database: CheckResult = { id: 'database', name: 'Base de datos', status: 'ok', detail: 'Conectada', latencyMs: 1 };
  others: CheckResult[] = [{ id: 'redis', name: 'Redis', status: 'off', detail: 'Sin configurar' }];

  async runDatabaseCheck(): Promise<CheckResult> {
    return this.database;
  }

  async runAll(): Promise<CheckResult[]> {
    return [this.database, ...this.others];
  }
}

class CountingRateLimitService {
  private hits = 0;

  async hit(_key: string, limit: number) {
    this.hits += 1;
    return { allowed: this.hits <= limit, count: this.hits };
  }
}

describe('GET /api/health', () => {
  let testApp: HttpTestApp;
  let checks: FakeHealthChecks;

  beforeEach(async () => {
    checks = new FakeHealthChecks();
    testApp = await buildHttpTestApp({
      controllers: [HealthReportController],
      providers: [
        { provide: HealthChecks, useValue: checks },
        { provide: RateLimitService, useValue: new CountingRateLimitService() },
        { provide: ConfigService, useValue: new ConfigService({ HEALTH_TOKEN }) },
      ],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  const get = () => request(testApp.app.getHttpServer()).get('/api/health');

  it('answers an uptime probe without credentials with the database status only', async () => {
    const response = await get().expect(200);

    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({ status: 'ok', checkedAt: expect.any(String) });
  });

  it('answers 503 down to an uptime probe when the database fails', async () => {
    checks.database = { ...checks.database, status: 'error', detail: 'No se pudo conectar' };

    const response = await get().expect(503);

    expect(response.body.status).toBe('down');
  });

  it('rejects a wrong token with 401 Invalid health token', async () => {
    const response = await get().set('Authorization', 'Bearer wrong').expect(401);

    expect(response.body.message).toBe('Invalid health token');
  });

  it('returns the full report for the right token, with or without the Bearer prefix', async () => {
    const response = await get().set('Authorization', `Bearer ${HEALTH_TOKEN}`).expect(200);
    await get().set('Authorization', HEALTH_TOKEN).expect(200);

    expect(response.body).toEqual({
      status: 'ok',
      checkedAt: expect.any(String),
      checks: [checks.database, ...checks.others],
    });
  });

  it('reports degraded when a check other than the database fails', async () => {
    checks.others = [{ id: 'redis', name: 'Redis', status: 'error', detail: 'No se pudo conectar', latencyMs: 2 }];

    const response = await get().set('Authorization', `Bearer ${HEALTH_TOKEN}`).expect(200);

    expect(response.body.status).toBe('degraded');
  });

  it('limits full reports to 10 a minute with 429 and Retry-After', async () => {
    for (let report = 0; report < 10; report++) {
      await get().set('Authorization', `Bearer ${HEALTH_TOKEN}`).expect(200);
    }

    const blocked = await get().set('Authorization', `Bearer ${HEALTH_TOKEN}`).expect(429);

    expect(blocked.body.message).toBe('Too many requests');
    expect(blocked.headers['retry-after']).toBe('60');
  });
});
