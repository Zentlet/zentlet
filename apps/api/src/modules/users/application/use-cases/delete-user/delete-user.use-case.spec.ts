import { describe, expect, it } from 'vitest';

import type { CancelSubscriptionUseCase } from '../../../../billing/application/use-cases/cancel-subscription/cancel-subscription.use-case';
import type { HandOverTransactionListsUseCase } from '../../../../transaction/application/use-cases/hand-over-transaction-lists/hand-over-transaction-lists.use-case';
import { InMemoryUserRepository } from '../../../infrastructure/user/in-memory-user.repository';
import { DeleteUserUseCase } from './delete-user.use-case';

async function build(
  options: { cancelFails?: boolean; handOverFails?: boolean } = {},
) {
  const userRepository = new InMemoryUserRepository();
  const calls: string[] = [];
  const useCase = new DeleteUserUseCase(
    userRepository,
    {
      execute: async (userId: string, actor: string) => {
        if (options.cancelFails) {
          throw new Error('billing unavailable');
        }
        calls.push(`cancel:${userId}:${actor}`);
        return true;
      },
    } as unknown as CancelSubscriptionUseCase,
    {
      execute: async (userId: string) => {
        if (options.handOverFails) {
          throw new Error('transaction lists unavailable');
        }
        calls.push(`hand-over:${userId}`);
      },
    } as unknown as HandOverTransactionListsUseCase,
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

  return { useCase, userRepository, calls };
}

describe('DeleteUserUseCase', () => {
  it('cancels the subscription, hands over the lists and then deletes the user', async () => {
    const { useCase, userRepository, calls } = await build();

    await useCase.execute('user-1');

    expect(calls).toEqual(['cancel:user-1:system', 'hand-over:user-1']);
    expect(await userRepository.findById('user-1')).toBeNull();
  });

  it('keeps the user when the subscription cannot be cancelled', async () => {
    const { useCase, userRepository, calls } = await build({
      cancelFails: true,
    });

    await expect(useCase.execute('user-1')).rejects.toThrow(
      'billing unavailable',
    );

    expect(calls).toEqual([]);
    expect(await userRepository.findById('user-1')).not.toBeNull();
  });

  it('keeps the user when the lists cannot be handed over, even though the subscription was already cancelled', async () => {
    const { useCase, userRepository, calls } = await build({
      handOverFails: true,
    });

    await expect(useCase.execute('user-1')).rejects.toThrow(
      'transaction lists unavailable',
    );

    expect(calls).toEqual(['cancel:user-1:system']);
    expect(await userRepository.findById('user-1')).not.toBeNull();
  });
});
