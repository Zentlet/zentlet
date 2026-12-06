import { describe, expect, it } from 'vitest';
import { InMemoryUserRepository } from '../../../../user/infrastructure/in-memory-user.repository';
import { InMemoryAccountRepository } from '../../../infrastructure/account/in-memory-account.repository';
import { GetCurrentAccountUseCase } from './get-current-account.use-case';

const USER_ID = 'user-1';

function buildUseCase() {
  const accountRepository = new InMemoryAccountRepository();
  const userRepository = new InMemoryUserRepository();
  return {
    accountRepository,
    useCase: new GetCurrentAccountUseCase(userRepository, accountRepository),
  };
}

describe('GetCurrentAccountUseCase', () => {
  it('reports a password when the user has a credential account', async () => {
    const { useCase, accountRepository } = buildUseCase();
    await accountRepository.setCredentialPassword(USER_ID, 'a-hash');

    const account = await useCase.execute({ userId: USER_ID });

    expect(account.hasPassword).toBe(true);
  });

  it('reports no password for a user that only signs in with a provider', async () => {
    const { useCase, accountRepository } = buildUseCase();
    const now = new Date();
    await accountRepository.create({
      id: 'account-1',
      accountId: 'subject-1',
      providerId: 'google',
      userId: USER_ID,
      password: null,
      createdAt: now,
      updatedAt: now,
    });

    const account = await useCase.execute({ userId: USER_ID });

    expect(account.hasPassword).toBe(false);
  });

  it('reports the onboarding as not completed for a new user', async () => {
    const { useCase } = buildUseCase();

    const account = await useCase.execute({ userId: USER_ID });

    expect(account.onboardingCompletedAt).toBeNull();
  });
});
