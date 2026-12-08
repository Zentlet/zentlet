import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { CompleteOnboardingUseCase } from '../../../application/use-cases/complete-onboarding/complete-onboarding.use-case';
import { UserRepository } from '../../../domain/user.repository';
import { OnboardingController } from '../onboarding.controller';

const USER_ID = 'user-1';
const OTHER_USER_ID = 'user-2';

describe('OnboardingController', () => {
  let testApp: HttpTestApp;
  let userRepository: UserRepository;

  beforeEach(async () => {
    testApp = await buildHttpTestApp({
      controllers: [OnboardingController],
      providers: [CompleteOnboardingUseCase],
    });
    userRepository = testApp.app.get(UserRepository);
  });

  afterEach(async () => {
    vi.useRealTimers();
    await testApp.app.close();
  });

  it('marks the onboarding of the signed-in user as completed and answers 204 with no body', async () => {
    const agent = await testApp.signedInAs(USER_ID);

    const response = await agent.post('/api/account/onboarding').expect(204);

    expect(response.text).toBe('');
    expect(await userRepository.findOnboardingCompletedAt(USER_ID)).toBeInstanceOf(Date);
  });

  it('keeps the first completion date when the onboarding is completed again', async () => {
    const agent = await testApp.signedInAs(USER_ID);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T08:00:00.000Z'));
    await agent.post('/api/account/onboarding').expect(204);

    vi.setSystemTime(new Date('2026-12-05T08:00:00.000Z'));
    await agent.post('/api/account/onboarding').expect(204);

    expect(await userRepository.findOnboardingCompletedAt(USER_ID)).toEqual(new Date('2026-12-02T08:00:00.000Z'));
  });

  it('leaves the onboarding of other users untouched', async () => {
    await testApp.signedInAs(OTHER_USER_ID);
    const agent = await testApp.signedInAs(USER_ID);

    await agent.post('/api/account/onboarding').expect(204);

    expect(await userRepository.findOnboardingCompletedAt(OTHER_USER_ID)).toBeNull();
  });

  it('rejects a request without a session with 401', async () => {
    await request(testApp.app.getHttpServer()).post('/api/account/onboarding').expect(401);
  });
});
