import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { RateLimitService } from '../../../../../shared/infrastructure/rate-limit/rate-limit.service';
import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { RecordCookieConsentUseCase } from '../../../application/use-cases/record-cookie-consent/record-cookie-consent.use-case';
import { SyncCookieConsentUseCase } from '../../../application/use-cases/sync-cookie-consent/sync-cookie-consent.use-case';
import { CookieConsentRepository } from '../../../domain/cookie-consent.repository';
import { InMemoryCookieConsentRepository } from '../../../infrastructure/in-memory-cookie-consent.repository';
import { CookieConsentController } from '../cookie-consent.controller';

class CountingRateLimitService {
  readonly hitsByKey = new Map<string, number>();
  readonly windowsByKey = new Map<string, number>();

  async hit(key: string, limit: number, windowMs: number): Promise<{ allowed: boolean; count: number }> {
    const count = (this.hitsByKey.get(key) ?? 0) + 1;
    this.hitsByKey.set(key, count);
    this.windowsByKey.set(key, windowMs);
    return { allowed: count <= limit, count };
  }
}

const VISITOR_ID = '6f1c2b8e-3d4a-4f5b-9c7d-1e2f3a4b5c6d';
const OTHER_VISITOR_ID = '0a9b8c7d-6e5f-4a3b-8c1d-2e3f4a5b6c7d';
const CONSENTS_PER_HOUR = 30;

function consentBody(overrides: Record<string, unknown> = {}) {
  return {
    visitorId: VISITOR_ID,
    granted: ['analytics'],
    policyVersion: '2026-09-26',
    source: 'banner',
    ...overrides,
  };
}

describe('CookieConsentController', () => {
  let testApp: HttpTestApp;
  let consents: InMemoryCookieConsentRepository;
  let rateLimit: CountingRateLimitService;

  beforeEach(async () => {
    consents = new InMemoryCookieConsentRepository();
    rateLimit = new CountingRateLimitService();
    testApp = await buildHttpTestApp({
      controllers: [CookieConsentController],
      providers: [
        RecordCookieConsentUseCase,
        SyncCookieConsentUseCase,
        { provide: CookieConsentRepository, useValue: consents },
        { provide: RateLimitService, useValue: rateLimit },
      ],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('POST /api/cookie-consent', () => {
    it('answers 201 with the new id for an anonymous visitor and stores the consent without a user', async () => {
      const response = await request(testApp.app.getHttpServer())
        .post('/api/cookie-consent')
        .set('User-Agent', 'Mozilla/5.0 test')
        .send(consentBody({ source: 'settings' }))
        .expect(201);

      const [stored] = consents.all();
      expect(response.body).toEqual({ id: stored?.id });
      expect(response.headers['set-cookie']).toBeUndefined();
      expect(consents.all()).toEqual([
        {
          id: expect.any(String),
          visitorId: VISITOR_ID,
          userId: null,
          granted: ['analytics'],
          policyVersion: '2026-09-26',
          source: 'settings',
          userAgent: 'Mozilla/5.0 test',
          createdAt: expect.any(Date),
        },
      ]);
    });

    it('stores an empty grant list when the visitor rejects every optional cookie', async () => {
      await request(testApp.app.getHttpServer())
        .post('/api/cookie-consent')
        .send(consentBody({ granted: [] }))
        .expect(201);

      expect(consents.all()[0]?.granted).toEqual([]);
    });

    it('truncates the user agent to 512 characters and stores null when it is missing', async () => {
      await request(testApp.app.getHttpServer())
        .post('/api/cookie-consent')
        .set('User-Agent', 'a'.repeat(600))
        .send(consentBody())
        .expect(201);
      await request(testApp.app.getHttpServer())
        .post('/api/cookie-consent')
        .set('User-Agent', '')
        .send(consentBody())
        .expect(201);

      expect(consents.all().map((consent) => consent.userAgent)).toEqual(['a'.repeat(512), null]);
    });

    it("stores a signed-in visitor's consent under the user and claims the visitor's earlier anonymous consents", async () => {
      await request(testApp.app.getHttpServer()).post('/api/cookie-consent').send(consentBody({ granted: [] })).expect(201);
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/cookie-consent').send(consentBody()).expect(201);

      expect(response.body).toEqual({ id: expect.any(String) });
      expect(consents.all().map((consent) => consent.userId)).toEqual(['user-1', 'user-1']);
    });

    it("never claims a consent of the same visitor that already belongs to another user", async () => {
      const otherAgent = await testApp.signedInAs('user-2');
      await otherAgent.post('/api/cookie-consent').send(consentBody()).expect(201);
      const agent = await testApp.signedInAs('user-1');

      await agent.post('/api/cookie-consent').send(consentBody({ granted: [] })).expect(201);

      expect(consents.all().map((consent) => consent.userId)).toEqual(['user-2', 'user-1']);
    });

    it('answers 422 with the first issue when the body is invalid and stores nothing', async () => {
      const response = await request(testApp.app.getHttpServer())
        .post('/api/cookie-consent')
        .send(consentBody({ policyVersion: 'latest' }))
        .expect(422);

      expect(response.body).toMatchObject({ message: expect.stringMatching(/^policyVersion: /) });
      expect(consents.all()).toEqual([]);
      expect(rateLimit.hitsByKey.size).toBe(0);
    });

    it("answers 422 'Invalid body' when the body is not an object", async () => {
      const response = await request(testApp.app.getHttpServer())
        .post('/api/cookie-consent')
        .send([consentBody()])
        .expect(422);

      expect(response.body).toMatchObject({ message: 'Invalid body' });
    });

    it('rejects an unknown cookie category with 422', async () => {
      const response = await request(testApp.app.getHttpServer())
        .post('/api/cookie-consent')
        .send(consentBody({ granted: ['marketing'] }))
        .expect(422);

      expect(response.body).toMatchObject({ message: expect.stringMatching(/^granted\.0: /) });
    });

    it('rejects more grants than known categories with 422, before removing duplicates, like apps/web', async () => {
      const response = await request(testApp.app.getHttpServer())
        .post('/api/cookie-consent')
        .send(consentBody({ granted: ['analytics', 'analytics'] }))
        .expect(422);

      expect(response.body).toMatchObject({ message: expect.stringMatching(/^granted: /) });
    });

    it('answers 429 with Retry-After 3600 once the client IP exceeds 30 consents per hour, whatever the visitor id', async () => {
      const server = testApp.app.getHttpServer();
      for (let attempt = 0; attempt < CONSENTS_PER_HOUR; attempt += 1) {
        const visitorId = attempt % 2 === 0 ? VISITOR_ID : OTHER_VISITOR_ID;
        await request(server).post('/api/cookie-consent').send(consentBody({ visitorId })).expect(201);
      }

      const response = await request(server).post('/api/cookie-consent').send(consentBody()).expect(429);

      expect(response.body).toMatchObject({ message: 'Too many requests' });
      expect(response.headers['retry-after']).toBe('3600');
      expect(consents.all()).toHaveLength(CONSENTS_PER_HOUR);
      const [limitKey] = [...rateLimit.hitsByKey.keys()];
      expect(limitKey).toMatch(/^cookie-consent:.+/);
      expect(rateLimit.windowsByKey.get(limitKey ?? '')).toBe(60 * 60 * 1000);
    });
  });

  describe('POST /api/cookie-consent/sync', () => {
    it('rejects a request without a session with 401', async () => {
      const response = await request(testApp.app.getHttpServer())
        .post('/api/cookie-consent/sync')
        .send({ visitorId: VISITOR_ID })
        .expect(401);

      expect(response.body).toMatchObject({ message: 'Unauthorized' });
    });

    it("claims the visitor's anonymous consents and answers 200 with the user's latest consent", async () => {
      const server = testApp.app.getHttpServer();
      await request(server).post('/api/cookie-consent').send(consentBody({ granted: [] })).expect(201);
      await request(server).post('/api/cookie-consent').send(consentBody({ policyVersion: '2026-10-01' })).expect(201);
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/cookie-consent/sync').send({ visitorId: VISITOR_ID }).expect(200);

      const latest = consents.all()[1];
      expect(response.body).toEqual({
        granted: ['analytics'],
        policyVersion: '2026-10-01',
        createdAt: latest?.createdAt.toISOString(),
      });
      expect(consents.all().map((consent) => consent.userId)).toEqual(['user-1', 'user-1']);
    });

    it('answers 200 with a JSON null body when the user has no consent', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/cookie-consent/sync').send({ visitorId: VISITOR_ID }).expect(200);

      expect(response.headers['content-type']).toMatch(/application\/json/);
      expect(response.text).toBe('null');
    });

    it("never attaches another user's consent for the same visitor id", async () => {
      const otherAgent = await testApp.signedInAs('user-2');
      await otherAgent.post('/api/cookie-consent').send(consentBody()).expect(201);
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/cookie-consent/sync').send({ visitorId: VISITOR_ID }).expect(200);

      expect(response.text).toBe('null');
      expect(consents.all().map((consent) => consent.userId)).toEqual(['user-2']);
    });

    it('answers 422 when the visitor id is not a UUID', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/cookie-consent/sync').send({ visitorId: 'visitor-1' }).expect(422);

      expect(response.body).toMatchObject({ message: expect.stringMatching(/^visitorId: /) });
    });
  });
});
