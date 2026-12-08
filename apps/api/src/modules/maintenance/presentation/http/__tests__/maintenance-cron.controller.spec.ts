import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { CronSecretGuard } from '../../../../../shared/presentation/http/cron-secret.guard';
import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { RunCleanupUseCase } from '../../../application/use-cases/run-cleanup/run-cleanup.use-case';
import { RetentionRepository } from '../../../domain/retention.repository';
import { InMemoryRetentionRepository } from '../../../infrastructure/in-memory-retention.repository';
import { MaintenanceCronController } from '../maintenance-cron.controller';

const CRON_SECRET = 'cron-secret-for-tests';
const NOW = new Date('2026-09-29T09:00:00.000Z');
const ALREADY_EXPIRED = new Date('2026-09-29T08:59:59.999Z');

describe('MaintenanceCronController', () => {
  let testApp: HttpTestApp;
  let retentionRepository: InMemoryRetentionRepository;

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    retentionRepository = new InMemoryRetentionRepository();
    retentionRepository.whatsappLinkCodes = [{ expiresAt: ALREADY_EXPIRED }, { expiresAt: NOW }];
    testApp = await buildHttpTestApp({
      controllers: [MaintenanceCronController],
      providers: [
        RunCleanupUseCase,
        CronSecretGuard,
        { provide: ConfigService, useValue: new ConfigService({ CRON_SECRET }) },
        { provide: RetentionRepository, useValue: retentionRepository },
        { provide: Logger, useClass: FakeLogger },
      ],
    });
  });

  afterEach(async () => {
    vi.useRealTimers();
    await testApp.app.close();
  });

  it('rejects a call without a bearer secret with 401 and deletes nothing', async () => {
    const response = await request(testApp.app.getHttpServer()).get('/api/cron/cleanup').expect(401);

    expect(response.body).toEqual({ message: 'Unauthorized' });
    expect(retentionRepository.whatsappLinkCodes).toHaveLength(2);
  });

  it('rejects a call with a wrong bearer secret with 401 and deletes nothing', async () => {
    const response = await request(testApp.app.getHttpServer())
      .get('/api/cron/cleanup')
      .set('Authorization', 'Bearer wrong')
      .expect(401);

    expect(response.body).toEqual({ message: 'Unauthorized' });
    expect(retentionRepository.whatsappLinkCodes).toHaveLength(2);
  });

  it('runs the cleanup with the right bearer secret and answers 200 with the deleted counts', async () => {
    const response = await request(testApp.app.getHttpServer())
      .get('/api/cron/cleanup')
      .set('Authorization', `Bearer ${CRON_SECRET}`)
      .expect(200);

    expect(response.body).toEqual({
      deleted: {
        usageLimits: 0,
        authRateLimits: 0,
        sessions: 0,
        verifications: 0,
        notifications: 0,
        inboxItems: 0,
        whatsappMessages: 0,
        whatsappLinkCodes: 1,
      },
      usersWithoutConsent: 0,
    });
    expect(retentionRepository.whatsappLinkCodes).toEqual([{ expiresAt: NOW }]);
  });

  it('answers 500 with the apps/web message when the cleanup fails', async () => {
    vi.spyOn(retentionRepository, 'deleteNotificationsBefore').mockRejectedValue(new Error('database down'));

    const response = await request(testApp.app.getHttpServer())
      .get('/api/cron/cleanup')
      .set('Authorization', `Bearer ${CRON_SECRET}`)
      .expect(500);

    expect(response.body).toEqual({ message: 'Error running cleanup' });
  });
});
