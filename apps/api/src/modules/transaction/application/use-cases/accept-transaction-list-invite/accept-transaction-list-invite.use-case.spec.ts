import { beforeEach, describe, expect, it } from 'vitest';
import { TransactionListCurrencyMismatchError, TransactionListInviteInvalidError } from '../../../domain/transaction-list.errors';
import { InMemoryAccountCurrencyAdapter } from '../../../infrastructure/account-currency/in-memory-account-currency.adapter';
import { InMemoryTransactionStore } from '../../../infrastructure/in-memory-transaction.store';
import { InMemoryTransactionListRepository } from '../../../infrastructure/transaction-list/in-memory-transaction-list.repository';
import { RecordingTransactionListNotifier } from '../../../infrastructure/transaction-list/recording-transaction-list-notifier';
import { InMemoryTransactionListInviteRepository } from '../../../infrastructure/transaction-list-invite/in-memory-transaction-list-invite.repository';
import { InMemoryTransactionListMemberRepository } from '../../../infrastructure/transaction-list-member/in-memory-transaction-list-member.repository';
import { hashInviteToken } from '../../../domain/transaction-list-invite/invite-token';
import { AcceptTransactionListInviteUseCase } from './accept-transaction-list-invite.use-case';

const OWNER_ID = 'owner-1';
const LIST_ID = 'list-1';
const TOKEN = 'plain-text-invite-token';
const NOW = new Date('2026-01-10T00:00:00Z');

function makeUseCase() {
  const store = new InMemoryTransactionStore();
  const transactionListMemberRepository = new InMemoryTransactionListMemberRepository(store);
  const transactionListInviteRepository = new InMemoryTransactionListInviteRepository(transactionListMemberRepository, store);
  const transactionListRepository = new InMemoryTransactionListRepository(store);
  const accountCurrency = new InMemoryAccountCurrencyAdapter(store);

  transactionListRepository.seedList({
    id: LIST_ID,
    ownerId: OWNER_ID,
    privateOwnerId: null,
    currency: 'PEN',
    name: 'Shared list',
    icon: '👥',
    color: '#fff',
    description: null,
  });
  transactionListMemberRepository.seedMember(LIST_ID, OWNER_ID, 'owner');

  const useCase = new AcceptTransactionListInviteUseCase(
    transactionListInviteRepository,
    transactionListMemberRepository,
    transactionListRepository,
    accountCurrency,
    new RecordingTransactionListNotifier(),
  );

  return { useCase, transactionListMemberRepository, transactionListInviteRepository, accountCurrency };
}

function seedInvite(
  repository: InMemoryTransactionListInviteRepository,
  hash: string,
  overrides: Partial<{ expiresAt: Date; acceptedAt: Date | null; revokedAt: Date | null; role: 'editor' | 'viewer' }> = {},
) {
  repository.seedInvite({
    id: crypto.randomUUID(),
    listId: LIST_ID,
    role: overrides.role ?? 'editor',
    email: null,
    expiresAt: overrides.expiresAt ?? new Date('2026-02-01T00:00:00Z'),
    createdAt: new Date('2026-01-01T00:00:00Z'),
    acceptedAt: overrides.acceptedAt ?? null,
    revokedAt: overrides.revokedAt ?? null,
    tokenHash: hash,
  });
}

describe('AcceptTransactionListInviteUseCase', () => {
  let setup: ReturnType<typeof makeUseCase>;

  beforeEach(() => {
    setup = makeUseCase();
  });

  it('joins the list and creates the membership row', async () => {
    const { useCase, transactionListInviteRepository, transactionListMemberRepository } = setup;
    seedInvite(transactionListInviteRepository, hashInviteToken(TOKEN));

    const result = await useCase.execute({ userId: 'new-member', token: TOKEN }, NOW);

    expect(result).toEqual({ listId: LIST_ID, joined: true });
    const membership = await transactionListMemberRepository.find(LIST_ID, 'new-member');
    expect(membership?.role).toBe('editor');
  });

  it('rejects an unknown token', async () => {
    const { useCase } = setup;

    await expect(useCase.execute({ userId: 'new-member', token: 'unknown' }, NOW)).rejects.toThrow(
      TransactionListInviteInvalidError,
    );
  });

  it('rejects an expired invite', async () => {
    const { useCase, transactionListInviteRepository } = setup;
    seedInvite(transactionListInviteRepository, hashInviteToken(TOKEN), { expiresAt: new Date('2026-01-01T00:00:00Z') });

    await expect(useCase.execute({ userId: 'new-member', token: TOKEN }, NOW)).rejects.toThrow(
      TransactionListInviteInvalidError,
    );
  });

  it('rejects a revoked invite', async () => {
    const { useCase, transactionListInviteRepository } = setup;
    seedInvite(transactionListInviteRepository, hashInviteToken(TOKEN), { revokedAt: new Date('2026-01-02T00:00:00Z') });

    await expect(useCase.execute({ userId: 'new-member', token: TOKEN }, NOW)).rejects.toThrow(
      TransactionListInviteInvalidError,
    );
  });

  it('rejects accepting the same invite twice', async () => {
    const { useCase, transactionListInviteRepository } = setup;
    seedInvite(transactionListInviteRepository, hashInviteToken(TOKEN), { acceptedAt: new Date('2026-01-05T00:00:00Z') });

    await expect(useCase.execute({ userId: 'new-member', token: TOKEN }, NOW)).rejects.toThrow(
      TransactionListInviteInvalidError,
    );
  });

  it('is idempotent when the caller is already a member', async () => {
    const { useCase, transactionListInviteRepository } = setup;
    seedInvite(transactionListInviteRepository, hashInviteToken(TOKEN));

    const result = await useCase.execute({ userId: OWNER_ID, token: TOKEN }, NOW);

    expect(result).toEqual({ listId: LIST_ID, joined: false });
  });

  it('rejects an editor invite when the list currency differs from the account currency', async () => {
    const { useCase, transactionListInviteRepository, transactionListMemberRepository, accountCurrency } = setup;
    seedInvite(transactionListInviteRepository, hashInviteToken(TOKEN), { role: 'editor' });
    accountCurrency.seedAccountCurrency('new-member', 'USD');

    await expect(useCase.execute({ userId: 'new-member', token: TOKEN }, NOW)).rejects.toThrow(
      TransactionListCurrencyMismatchError,
    );
    expect(await transactionListMemberRepository.find(LIST_ID, 'new-member')).toBeNull();
  });

  it('lets a viewer invite through even when the currencies differ', async () => {
    const { useCase, transactionListInviteRepository, accountCurrency } = setup;
    seedInvite(transactionListInviteRepository, hashInviteToken(TOKEN), { role: 'viewer' });
    accountCurrency.seedAccountCurrency('new-member', 'USD');

    const result = await useCase.execute({ userId: 'new-member', token: TOKEN }, NOW);

    expect(result).toEqual({ listId: LIST_ID, joined: true });
  });
});
