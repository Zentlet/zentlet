import { describe, expect, it } from 'vitest';

import { InMemoryInboxLedger } from '../../../infrastructure/inbox-ledger/in-memory-inbox-ledger';
import { InMemoryInboxSenderRepository } from '../../../infrastructure/inbox-sender/in-memory-inbox-sender.repository';
import { InMemoryInboxTransactionRepository } from '../../../infrastructure/inbox-transaction/in-memory-inbox-transaction.repository';
import { InMemoryMerchantRuleRepository } from '../../../infrastructure/merchant-rule/in-memory-merchant-rule.repository';
import { AcceptInboxTransactionUseCase } from './accept-inbox-transaction.use-case';

const USER = 'user-1';
const input = { description: 'Almuerzo', amount: 14.5, type: 'expense' as const, categoryId: 'food', transactionDate: '2026-09-24' };

async function seedPendingTransaction(inboxTransactionRepository: InMemoryInboxTransactionRepository) {
  inboxTransactionRepository.seedCategory(USER, { id: 'food', name: 'Comida', icon: 'cart', color: '#000' });
  await inboxTransactionRepository.insert({
    userId: USER,
    externalId: 'message-1',
    senderAddress: 'alerts@shop.pe',
    bank: null,
    subject: 'Consumo',
    parser: 'generic',
    isVerified: false,
    isNewSender: true,
    type: 'expense',
    amount: 14.5,
    currency: 'PEN',
    merchant: 'IKF A53',
    description: 'IKF A53',
    categoryId: null,
    isLearned: false,
    transactionDate: new Date('2026-09-24'),
    cardLast4: null,
    reference: '576278',
    duplicateOfId: null,
    receivedAt: new Date('2026-09-25T04:55:00.000Z'),
  });
  const [item] = await inboxTransactionRepository.findPending(USER);
  return item;
}

function setup() {
  const inboxTransactionRepository = new InMemoryInboxTransactionRepository();
  const inboxSenderRepository = new InMemoryInboxSenderRepository();
  const merchantRuleRepository = new InMemoryMerchantRuleRepository();
  const inboxLedger = new InMemoryInboxLedger();
  const useCase = new AcceptInboxTransactionUseCase(inboxTransactionRepository, inboxSenderRepository, merchantRuleRepository, inboxLedger);
  return { inboxTransactionRepository, inboxSenderRepository, merchantRuleRepository, inboxLedger, useCase };
}

describe('AcceptInboxTransactionUseCase', () => {
  it('records the real transaction, links it to the candidate, learns the merchant rule, and trusts the sender', async () => {
    const { inboxTransactionRepository, inboxSenderRepository, merchantRuleRepository, inboxLedger, useCase } = setup();
    const item = await seedPendingTransaction(inboxTransactionRepository);

    const result = await useCase.execute(USER, item.id, input);

    const expectedTransaction = {
      id: item.id,
      description: 'Almuerzo',
      amount: 14.5,
      type: 'expense',
      categoryId: 'food',
      transactionDate: new Date('2026-09-24'),
      reference: '576278',
      recurringTransactionId: null,
      listId: `private-list-${USER}`,
    };
    expect(result).toEqual({ transaction: expectedTransaction });
    expect(inboxLedger.recordedFor(USER)).toEqual([expectedTransaction]);
    expect(await inboxTransactionRepository.findPendingOwned(USER, item.id)).toBeNull();
    expect(inboxTransactionRepository.findById(item.id)).toMatchObject({ status: 'accepted', categoryId: 'food', transactionId: item.id });
    expect(await merchantRuleRepository.find(USER, 'ikf')).toEqual({ categoryId: 'food', description: 'Almuerzo' });
    const [sender] = await inboxSenderRepository.findAll(USER);
    expect(sender).toMatchObject({ address: 'alerts@shop.pe', acceptedCount: 1 });
  });

  it('a missing candidate is not_found', async () => {
    const { useCase } = setup();

    expect(await useCase.execute(USER, 'missing', input)).toEqual({ error: 'not_found' });
  });

  it('another user\'s candidate is not_found and records nothing', async () => {
    const { inboxTransactionRepository, inboxLedger, useCase } = setup();
    const item = await seedPendingTransaction(inboxTransactionRepository);

    expect(await useCase.execute('intruder', item.id, input)).toEqual({ error: 'not_found' });
    expect(inboxLedger.recordedFor('intruder')).toEqual([]);
    expect(await inboxTransactionRepository.findPendingOwned(USER, item.id)).not.toBeNull();
  });

  it('a retry after the ledger already recorded the transaction reuses it instead of creating a second one', async () => {
    const { inboxTransactionRepository, inboxLedger, useCase } = setup();
    const item = await seedPendingTransaction(inboxTransactionRepository);
    await inboxLedger.record(item.id, { ...input, userId: USER, transactionDate: new Date('2026-09-24'), reference: '576278' });

    const result = await useCase.execute(USER, item.id, input);

    expect(result).toMatchObject({ transaction: { id: item.id } });
    expect(inboxLedger.recordedFor(USER)).toHaveLength(1);
  });

  it('a category owned by another user is category_not_found', async () => {
    const { inboxTransactionRepository, inboxLedger, useCase } = setup();
    const item = await seedPendingTransaction(inboxTransactionRepository);

    expect(await useCase.execute(USER, item.id, { ...input, categoryId: 'someone-elses-category' })).toEqual({ error: 'category_not_found' });
    expect(await inboxTransactionRepository.findPendingOwned(USER, item.id)).not.toBeNull();
    expect(inboxLedger.recordedFor(USER)).toEqual([]);
  });

  it('two concurrent accepts on the same candidate resolve it exactly once', async () => {
    const { inboxTransactionRepository, inboxSenderRepository, merchantRuleRepository, inboxLedger, useCase } = setup();
    const item = await seedPendingTransaction(inboxTransactionRepository);

    const [first, second] = await Promise.all([useCase.execute(USER, item.id, input), useCase.execute(USER, item.id, input)]);

    const results = [first, second];
    expect(results.filter((result) => 'transaction' in result)).toHaveLength(1);
    expect(inboxLedger.recordedFor(USER)).toHaveLength(1);
    expect(results.filter((result) => 'error' in result && result.error === 'not_found')).toHaveLength(1);
    expect(await merchantRuleRepository.find(USER, 'ikf')).toEqual({ categoryId: 'food', description: 'Almuerzo' });
    const [sender] = await inboxSenderRepository.findAll(USER);
    expect(sender).toMatchObject({ acceptedCount: 1 });
  });
});
