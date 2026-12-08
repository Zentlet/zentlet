import { afterEach, describe, expect, it, vi } from 'vitest';

import { InMemoryUserRepository } from '../../../infrastructure/in-memory-user.repository';
import { CompleteOnboardingUseCase } from './complete-onboarding.use-case';

const USER_ID = 'user-1';

async function buildUseCase() {
  const userRepository = new InMemoryUserRepository();
  const now = new Date('2026-12-01T10:00:00.000Z');
  await userRepository.create({
    id: USER_ID,
    email: 'user-1@example.com',
    name: 'User One',
    emailVerified: true,
    image: null,
    createdAt: now,
    updatedAt: now,
  });
  return { userRepository, useCase: new CompleteOnboardingUseCase(userRepository) };
}

describe('CompleteOnboardingUseCase', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('records when the user completed the onboarding', async () => {
    const { userRepository, useCase } = await buildUseCase();

    await useCase.execute(USER_ID);

    expect(await userRepository.findOnboardingCompletedAt(USER_ID)).toBeInstanceOf(Date);
  });

  it('keeps the first completion date when it runs again', async () => {
    const { userRepository, useCase } = await buildUseCase();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T08:00:00.000Z'));
    await useCase.execute(USER_ID);

    vi.setSystemTime(new Date('2026-12-05T08:00:00.000Z'));
    await useCase.execute(USER_ID);

    expect(await userRepository.findOnboardingCompletedAt(USER_ID)).toEqual(new Date('2026-12-02T08:00:00.000Z'));
  });

  it('records nothing for a user that does not exist', async () => {
    const { userRepository, useCase } = await buildUseCase();

    await useCase.execute('missing-user');

    expect(await userRepository.findOnboardingCompletedAt('missing-user')).toBeNull();
  });
});
