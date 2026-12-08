import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type RateLimitResult, RateLimitService } from '../../../../../shared/infrastructure/rate-limit/rate-limit.service';
import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { SubmitFeedbackUseCase } from '../../../application/use-cases/submit-feedback/submit-feedback.use-case';
import type { Feedback } from '../../../domain/feedback';
import { FeedbackRepository } from '../../../domain/feedback.repository';
import { FeedbackController } from '../feedback.controller';
import { FeedbackRateLimitGuard } from '../feedback-rate-limit.guard';

const USER_ID = 'user-1';
const OTHER_USER_ID = 'user-2';
const FEEDBACK_PER_HOUR = 10;
const HOUR_SECONDS = 60 * 60;

type RateLimitHit = { key: string; limit: number; windowMs: number };

class RecordingFeedbackRepository extends FeedbackRepository {
  readonly saved: Feedback[] = [];

  create(feedback: Feedback): Promise<Feedback> {
    this.saved.push(feedback);
    return Promise.resolve(feedback);
  }
}

class CountingRateLimitService {
  readonly hits: RateLimitHit[] = [];
  private readonly countsByKey = new Map<string, number>();

  hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    this.hits.push({ key, limit, windowMs });
    const count = (this.countsByKey.get(key) ?? 0) + 1;
    this.countsByKey.set(key, count);
    return Promise.resolve({ allowed: count <= limit, count });
  }
}

describe('FeedbackController', () => {
  let testApp: HttpTestApp;
  let feedbackRepository: RecordingFeedbackRepository;
  let rateLimitService: CountingRateLimitService;

  beforeEach(async () => {
    feedbackRepository = new RecordingFeedbackRepository();
    rateLimitService = new CountingRateLimitService();
    testApp = await buildHttpTestApp({
      controllers: [FeedbackController],
      providers: [
        SubmitFeedbackUseCase,
        FeedbackRateLimitGuard,
        { provide: FeedbackRepository, useValue: feedbackRepository },
        { provide: RateLimitService, useValue: rateLimitService },
      ],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('POST /api/feedback', () => {
    it('answers 401 without a session and neither counts a use nor saves anything', async () => {
      await request(testApp.app.getHttpServer()).post('/api/feedback').send({ message: 'Hola' }).expect(401);

      expect(rateLimitService.hits).toEqual([]);
      expect(feedbackRepository.saved).toEqual([]);
    });

    it('saves the trimmed feedback for the signed-in user with type "comment" by default and answers 201 with its id', async () => {
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.post('/api/feedback').send({ message: '  Me encanta el dictado  ' }).expect(201);

      expect(feedbackRepository.saved).toHaveLength(1);
      expect(response.body).toEqual({ id: feedbackRepository.saved[0]?.id });
      expect(feedbackRepository.saved[0]).toMatchObject({
        userId: USER_ID,
        message: 'Me encanta el dictado',
        type: 'comment',
        status: 'open',
        context: null,
      });
    });

    it('keeps the explicit type and only the known context fields', async () => {
      const agent = await testApp.signedInAs(USER_ID);

      await agent
        .post('/api/feedback')
        .send({
          message: 'La lista no carga',
          type: 'bug',
          context: { locale: 'es', path: '/admin', userAgent: 'Mozilla/5.0', online: true, email: 'x@y.z' },
        })
        .expect(201);

      expect(feedbackRepository.saved[0]).toMatchObject({
        type: 'bug',
        context: { locale: 'es', path: '/admin', userAgent: 'Mozilla/5.0', online: true },
      });
      expect(feedbackRepository.saved[0]?.context).not.toHaveProperty('email');
    });

    it('answers 422 with the first issue as "path: message" for a whitespace-only message', async () => {
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.post('/api/feedback').send({ message: '   ' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^message: /) });
      expect(feedbackRepository.saved).toEqual([]);
    });

    it('answers 422 for a type outside comment, bug and idea', async () => {
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.post('/api/feedback').send({ message: 'Algo', type: 'billing' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^type: /) });
    });

    it('answers 422 for a context field longer than its limit', async () => {
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent
        .post('/api/feedback')
        .send({ message: 'Hola', context: { locale: 'x'.repeat(11) } })
        .expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^context\.locale: /) });
    });

    it('answers 422 "Invalid body" when the body is not an object', async () => {
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.post('/api/feedback').send(['Hola']).expect(422);

      expect(response.body).toEqual({ message: 'Invalid body' });
    });

    it('counts each use under "feedback:<userId>" with 10 per hour', async () => {
      const agent = await testApp.signedInAs(USER_ID);

      await agent.post('/api/feedback').send({ message: 'Hola' }).expect(201);

      expect(rateLimitService.hits).toEqual([
        { key: `feedback:${USER_ID}`, limit: FEEDBACK_PER_HOUR, windowMs: HOUR_SECONDS * 1000 },
      ]);
    });

    it('answers 429 "Too many requests" with Retry-After 3600 once the user passes 10 per hour, before validating the body', async () => {
      const agent = await testApp.signedInAs(USER_ID);
      for (let sent = 0; sent < FEEDBACK_PER_HOUR; sent++) {
        await agent.post('/api/feedback').send({ message: `Mensaje ${sent}` }).expect(201);
      }

      const response = await agent.post('/api/feedback').send({ message: '   ' }).expect(429);

      expect(response.body).toEqual({ message: 'Too many requests' });
      expect(response.headers['retry-after']).toBe(String(HOUR_SECONDS));
      expect(feedbackRepository.saved).toHaveLength(FEEDBACK_PER_HOUR);
    });

    it('limits each user separately', async () => {
      const limitedAgent = await testApp.signedInAs(USER_ID);
      for (let sent = 0; sent <= FEEDBACK_PER_HOUR; sent++) {
        await limitedAgent.post('/api/feedback').send({ message: `Mensaje ${sent}` });
      }
      const otherAgent = await testApp.signedInAs(OTHER_USER_ID);

      await otherAgent.post('/api/feedback').send({ message: 'Hola' }).expect(201);
    });
  });
});
