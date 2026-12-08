import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { GetRecurringTransactionUseCase } from '../../../application/use-cases/get-recurring-transaction/get-recurring-transaction.use-case';
import { StopRecurringTransactionUseCase } from '../../../application/use-cases/stop-recurring-transaction/stop-recurring-transaction.use-case';
import type { RecurringTransaction } from '../../../domain/recurring-transaction/recurring-transaction';
import { RecurringTransactionRepository } from '../../../domain/recurring-transaction/recurring-transaction.repository';
import { InMemoryRecurringTransactionRepository } from '../../../infrastructure/recurring-transaction/in-memory-recurring-transaction.repository';
import { RecurringTransactionController } from '../recurring-transaction.controller';

const OWNER_ID = 'user-1';
const STRANGER_ID = 'user-2';
const RECURRING_ID = '3f2b8c1e-6d4a-4e9f-9a7b-1c2d3e4f5a6b';
const FAR_FUTURE = new Date('2100-01-01T00:00:00.000Z');

type Agent = Awaited<ReturnType<HttpTestApp['signedInAs']>>;

function ownedTemplate(): RecurringTransaction {
  const createdAt = new Date('2026-09-06T10:00:00.000Z');
  return {
    id: RECURRING_ID,
    userId: OWNER_ID,
    type: 'expense',
    amount: 45,
    description: 'Netflix',
    categoryId: 'category-1',
    frequency: 'MONTHLY',
    anchorDate: new Date('2026-09-06T00:00:00.000Z'),
    nextDueDate: new Date('2026-10-06T00:00:00.000Z'),
    createdAt,
    updatedAt: createdAt,
  };
}

describe('RecurringTransactionController', () => {
  let testApp: HttpTestApp;
  let recurringTransactionRepository: InMemoryRecurringTransactionRepository;
  let owner: Agent;
  let stranger: Agent;

  const anonymous = () => request(testApp.app.getHttpServer());

  beforeEach(async () => {
    recurringTransactionRepository = new InMemoryRecurringTransactionRepository();
    recurringTransactionRepository.seedTemplate(ownedTemplate(), 'list-1');

    testApp = await buildHttpTestApp({
      controllers: [RecurringTransactionController],
      providers: [
        GetRecurringTransactionUseCase,
        StopRecurringTransactionUseCase,
        { provide: RecurringTransactionRepository, useValue: recurringTransactionRepository },
      ],
    });
    owner = await testApp.signedInAs(OWNER_ID);
    stranger = await testApp.signedInAs(STRANGER_ID);
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('GET /api/recurring-transaction/:id', () => {
    it('rejects a request without a session with 401', async () => {
      const response = await anonymous().get(`/api/recurring-transaction/${RECURRING_ID}`).expect(401);

      expect(response.body).toMatchObject({ message: 'Unauthorized' });
    });

    it('answers 200 with the id, frequency and next due date of an owned series', async () => {
      const response = await owner.get(`/api/recurring-transaction/${RECURRING_ID}`).expect(200);

      expect(response.body).toEqual({ id: RECURRING_ID, frequency: 'MONTHLY', nextDueDate: '2026-10-06' });
    });

    it('answers 404 for a series that does not exist', async () => {
      const response = await owner.get('/api/recurring-transaction/missing').expect(404);

      expect(response.body).toEqual({ message: 'Recurring transaction not found' });
    });

    it('answers 404 for a series of another user', async () => {
      const response = await stranger.get(`/api/recurring-transaction/${RECURRING_ID}`).expect(404);

      expect(response.body).toEqual({ message: 'Recurring transaction not found' });
    });
  });

  describe('DELETE /api/recurring-transaction/:id', () => {
    it('rejects a request without a session with 401 and keeps the series', async () => {
      await anonymous().delete(`/api/recurring-transaction/${RECURRING_ID}`).expect(401);

      expect(await recurringTransactionRepository.findDueBy(FAR_FUTURE)).toHaveLength(1);
    });

    it('stops an owned series with 204 and an empty body', async () => {
      const response = await owner.delete(`/api/recurring-transaction/${RECURRING_ID}`).expect(204);

      expect(response.body).toEqual({});
      expect(response.text).toBe('');
      await owner.get(`/api/recurring-transaction/${RECURRING_ID}`).expect(404);
    });

    it('keeps the transactions the series already generated', async () => {
      const generatedBefore = recurringTransactionRepository.occurrenceCount(RECURRING_ID);

      await owner.delete(`/api/recurring-transaction/${RECURRING_ID}`).expect(204);

      expect(recurringTransactionRepository.occurrenceCount(RECURRING_ID)).toBe(generatedBefore);
    });

    it('answers 404 for a series that does not exist', async () => {
      const response = await owner.delete('/api/recurring-transaction/missing').expect(404);

      expect(response.body).toEqual({ message: 'Recurring transaction not found' });
    });

    it('answers 404 for a series of another user and keeps it', async () => {
      const response = await stranger.delete(`/api/recurring-transaction/${RECURRING_ID}`).expect(404);

      expect(response.body).toEqual({ message: 'Recurring transaction not found' });
      await owner.get(`/api/recurring-transaction/${RECURRING_ID}`).expect(200);
    });
  });
});
