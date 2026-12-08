import { TerminusModule } from '@nestjs/terminus';
import request from 'supertest';
import { afterEach, beforeEach, describe, it } from 'vitest';

import { PrismaService } from '../../shared/infrastructure/prisma/prisma.service';
import { buildHttpTestApp, type HttpTestApp } from '../../shared/testing/http-test-app';
import { HealthController } from '../health.controller';

describe('GET /health/live', () => {
  let testApp: HttpTestApp;

  beforeEach(async () => {
    testApp = await buildHttpTestApp({
      imports: [TerminusModule],
      controllers: [HealthController],
      providers: [{ provide: PrismaService, useValue: {} }],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  it('answers a liveness probe that carries no session', async () => {
    await request(testApp.app.getHttpServer()).get('/health/live').expect(200);
  });
});
