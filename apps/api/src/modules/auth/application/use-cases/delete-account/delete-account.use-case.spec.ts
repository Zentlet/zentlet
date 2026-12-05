import { describe, expect, it } from 'vitest';
import type { CancelSubscriptionUseCase } from '../../../../billing/application/use-cases/cancel-subscription/cancel-subscription.use-case';
import type { HandOverTransactionListsUseCase } from '../../../../transaction/application/use-cases/hand-over-transaction-lists/hand-over-transaction-lists.use-case';
import {
  InvalidPasswordError,
  SessionNotFreshError,
} from '../../../domain/auth.errors';
import { InMemoryAccountRepository } from '../../../infrastructure/account/in-memory-account.repository';
import { NodePasswordHasher } from '../../../infrastructure/credentials/node-password-hasher';
import { InMemoryUserRepository } from '../../../../users/infrastructure/user/in-memory-user.repository';
import { DeleteUserUseCase } from '../../../../users/application/use-cases/delete-user/delete-user.use-case';
import { DeleteAccountUseCase } from './delete-account.use-case';

const HOUR = 60 * 60 * 1000;

async function build(options: { withPassword: boolean }) {
  const userRepository = new InMemoryUserRepository();
  const accountRepository = new InMemoryAccountRepository();
  const passwordHasher = new NodePasswordHasher();
  const calls: string[] = [];
  const deleteUser = new DeleteUserUseCase(
    userRepository,
    {
      execute: async () => {
        calls.push('cancel');
        return true;
      },
    } as unknown as CancelSubscriptionUseCase,
    {
      execute: async () => {
        calls.push('hand-over');
      },
    } as unknown as HandOverTransactionListsUseCase,
  );
  const useCase = new DeleteAccountUseCase(
    accountRepository,
    passwordHasher,
    deleteUser,
  );

  const now = new Date();
  await userRepository.create({
    id: 'user-1',
    email: 'a@example.com',
    name: 'A',
    emailVerified: true,
    image: null,
    createdAt: now,
    updatedAt: now,
  });
  await accountRepository.create({
    id: 'account-1',
    accountId: options.withPassword ? 'user-1' : 'google-subject',
    providerId: options.withPassword ? 'credential' : 'google',
    userId: 'user-1',
    password: options.withPassword
      ? await passwordHasher.hash('secret-password')
      : null,
    createdAt: now,
    updatedAt: now,
  });

  return { useCase, userRepository, calls };
}

describe('DeleteAccountUseCase', () => {
  describe('an account with a password', () => {
    it('is deleted with the right password, whatever the age of the session', async () => {
      const { useCase, userRepository, calls } = await build({
        withPassword: true,
      });

      await useCase.execute({
        userId: 'user-1',
        password: 'secret-password',
        sessionCreatedAt: new Date(Date.now() - 100 * HOUR),
      });

      expect(await userRepository.findById('user-1')).toBeNull();
      expect(calls).toEqual(['cancel', 'hand-over']);
    });

    it('is kept with a wrong password', async () => {
      const { useCase, userRepository, calls } = await build({
        withPassword: true,
      });

      await expect(
        useCase.execute({
          userId: 'user-1',
          password: 'nope',
          sessionCreatedAt: new Date(),
        }),
      ).rejects.toThrow(InvalidPasswordError);

      expect(await userRepository.findById('user-1')).not.toBeNull();
      expect(calls).toEqual([]);
    });
  });

  describe('an account without a password', () => {
    it('is deleted from a session created within the last day', async () => {
      const { useCase, userRepository } = await build({ withPassword: false });

      await useCase.execute({
        userId: 'user-1',
        sessionCreatedAt: new Date(Date.now() - 23 * HOUR),
      });

      expect(await userRepository.findById('user-1')).toBeNull();
    });

    it('asks to sign in again when the session is older than a day', async () => {
      const { useCase, userRepository, calls } = await build({
        withPassword: false,
      });

      await expect(
        useCase.execute({
          userId: 'user-1',
          sessionCreatedAt: new Date(Date.now() - 25 * HOUR),
        }),
      ).rejects.toThrow(SessionNotFreshError);

      expect(await userRepository.findById('user-1')).not.toBeNull();
      expect(calls).toEqual([]);
    });
  });
});
