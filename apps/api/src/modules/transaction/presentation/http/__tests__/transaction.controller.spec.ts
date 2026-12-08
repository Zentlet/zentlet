import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildTransactionHttpTestApp, type TransactionHttpTestApp } from '../../../testing/transaction-http-test-app';

const OWNER = 'user-1';
const STRANGER = 'user-2';
const CATEGORY_ID = 'category-food';

function createBody(overrides: Record<string, unknown> = {}) {
  return {
    id: crypto.randomUUID(),
    description: 'Lunch',
    amount: 25.5,
    type: 'expense',
    categoryId: CATEGORY_ID,
    transactionDate: '2026-01-15',
    ...overrides,
  };
}

describe('TransactionController', () => {
  let testApp: TransactionHttpTestApp;

  beforeEach(async () => {
    testApp = await buildTransactionHttpTestApp();
    testApp.world.seedCategory({ id: CATEGORY_ID, ownerId: OWNER, name: 'Food' });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  const anonymous = () => request(testApp.app.getHttpServer());

  describe('GET /api/transaction', () => {
    it('rejects a request without a session with 401', async () => {
      const response = await anonymous().get('/api/transaction').expect(401);

      expect(response.body).toMatchObject({ message: 'Unauthorized' });
    });

    it("answers 200 with only the caller's transactions, serialized like apps/web", async () => {
      const own = testApp.world.seedTransaction({
        userId: OWNER,
        listId: 'list-1',
        categoryId: CATEGORY_ID,
        amount: 12.5,
        description: null,
        reference: 'REF-1',
      });
      testApp.world.seedTransaction({ userId: STRANGER, listId: 'list-2' });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.get('/api/transaction').expect(200);

      expect(response.body).toEqual({
        items: [
          {
            id: own.id,
            description: '',
            amount: 12.5,
            type: 'expense',
            categoryId: CATEGORY_ID,
            transactionDate: '2026-01-10',
            reference: 'REF-1',
            recurringTransactionId: null,
            listId: 'list-1',
          },
        ],
        nextCursor: null,
      });
    });

    it('pages with an opaque cursor until the last page', async () => {
      const newest = testApp.world.seedTransaction({ userId: OWNER, listId: 'l', transactionDate: new Date('2026-01-03') });
      const middle = testApp.world.seedTransaction({ userId: OWNER, listId: 'l', transactionDate: new Date('2026-01-02') });
      const oldest = testApp.world.seedTransaction({ userId: OWNER, listId: 'l', transactionDate: new Date('2026-01-01') });
      const agent = await testApp.signedInAs(OWNER);

      const firstPage = await agent.get('/api/transaction').query({ limit: 2 }).expect(200);
      const secondPage = await agent.get('/api/transaction').query({ limit: 2, cursor: firstPage.body.nextCursor }).expect(200);

      expect(firstPage.body.items.map((item: { id: string }) => item.id)).toEqual([newest.id, middle.id]);
      expect(secondPage.body.items.map((item: { id: string }) => item.id)).toEqual([oldest.id]);
      expect(secondPage.body.nextCursor).toBeNull();
    });

    it('treats "to" as exclusive and searches description or category name with "q"', async () => {
      const lunch = testApp.world.seedTransaction({
        userId: OWNER,
        listId: 'l',
        description: 'Lunch with team',
        transactionDate: new Date('2026-01-05'),
      });
      testApp.world.seedTransaction({ userId: OWNER, listId: 'l', description: 'Lunch', transactionDate: new Date('2026-01-10') });
      const byCategoryName = testApp.world.seedTransaction({
        userId: OWNER,
        listId: 'l',
        categoryId: CATEGORY_ID,
        description: 'Market',
        transactionDate: new Date('2026-01-04'),
      });
      const agent = await testApp.signedInAs(OWNER);

      const range = await agent.get('/api/transaction').query({ from: '2026-01-01', to: '2026-01-10' }).expect(200);
      const search = await agent.get('/api/transaction').query({ q: 'food', to: '2026-01-10' }).expect(200);

      expect(range.body.items.map((item: { id: string }) => item.id)).toEqual([lunch.id, byCategoryName.id]);
      expect(search.body.items.map((item: { id: string }) => item.id)).toEqual([byCategoryName.id]);
    });

    it('answers 422 with "path: issue" for an invalid query', async () => {
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.get('/api/transaction').query({ limit: 0 }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^limit: /) });
    });

    it('answers 422 "Invalid cursor" for a cursor that does not decode', async () => {
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.get('/api/transaction').query({ cursor: 'not-a-cursor' }).expect(422);

      expect(response.body).toEqual({ message: 'Invalid cursor' });
    });
  });

  describe('GET /api/transaction/summary', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().get('/api/transaction/summary').expect(401);
    });

    it("answers 200 with the caller's totals by category and which of the given ids exist for the caller", async () => {
      const expense = testApp.world.seedTransaction({ userId: OWNER, listId: 'l', categoryId: CATEGORY_ID, amount: 30 });
      testApp.world.seedTransaction({ userId: OWNER, listId: 'l', categoryId: 'salary', type: 'income', amount: 100 });
      const strangers = testApp.world.seedTransaction({ userId: STRANGER, listId: 'x', categoryId: CATEGORY_ID, amount: 999 });
      const missingId = crypto.randomUUID();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent
        .get('/api/transaction/summary')
        .query({ ids: [expense.id, strangers.id, missingId].join(',') })
        .expect(200);

      expect(response.body).toEqual({
        count: 2,
        expenseTotal: 30,
        incomeTotal: 100,
        byCategory: { [CATEGORY_ID]: { expense: 30, income: 0 }, salary: { expense: 0, income: 100 } },
        presentIds: [expense.id],
      });
    });

    it('answers 422 for an id list that is not made of uuids', async () => {
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.get('/api/transaction/summary').query({ ids: 'nope' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^ids\.0: /) });
    });
  });

  describe('GET /api/transaction/:id', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().get(`/api/transaction/${crypto.randomUUID()}`).expect(401);
    });

    it("answers 200 with the caller's own transaction", async () => {
      const own = testApp.world.seedTransaction({ userId: OWNER, listId: 'l' });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.get(`/api/transaction/${own.id}`).expect(200);

      expect(response.body).toMatchObject({ id: own.id, amount: 10, listId: 'l' });
    });

    it("answers 404 for another user's transaction", async () => {
      const strangers = testApp.world.seedTransaction({ userId: STRANGER, listId: 'l' });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.get(`/api/transaction/${strangers.id}`).expect(404);

      expect(response.body).toEqual({ message: 'Transaction not found' });
    });
  });

  describe('POST /api/transaction', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().post('/api/transaction').send(createBody()).expect(401);
    });

    it("answers 201 for a new transaction placed in the caller's private list", async () => {
      const agent = await testApp.signedInAs(OWNER);
      const body = createBody({ reference: 'R-9' });

      const response = await agent.post('/api/transaction').send(body).expect(201);

      const privateList = await testApp.world.lists.findPrivateList(OWNER);
      expect(response.body).toEqual({
        id: body.id,
        description: 'Lunch',
        amount: 25.5,
        type: 'expense',
        categoryId: CATEGORY_ID,
        transactionDate: '2026-01-15',
        reference: 'R-9',
        recurringTransactionId: null,
        listId: privateList?.id,
      });
    });

    it('answers 200 with the stored transaction when the same id is retried', async () => {
      const agent = await testApp.signedInAs(OWNER);
      const body = createBody();
      await agent.post('/api/transaction').send(body).expect(201);

      const response = await agent.post('/api/transaction').send({ ...body, amount: 99 }).expect(200);

      expect(response.body).toMatchObject({ id: body.id, amount: 25.5 });
    });

    it('answers 409 when the id already belongs to another user', async () => {
      const strangers = testApp.world.seedTransaction({ userId: STRANGER, listId: 'l' });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.post('/api/transaction').send(createBody({ id: strangers.id })).expect(409);

      expect(response.body).toEqual({ message: 'Transaction id already in use' });
    });

    it('answers 422 "Category not found" for a category the caller does not own', async () => {
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.post('/api/transaction').send(createBody({ categoryId: 'someone-elses' })).expect(422);

      expect(response.body).toEqual({ message: 'Category not found' });
    });

    it('answers 422 with "path: issue" for an invalid body', async () => {
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.post('/api/transaction').send(createBody({ transactionDate: '2026-02-30' })).expect(422);

      expect(response.body).toEqual({ message: 'transactionDate: Fecha inexistente' });
    });

    it("never places a transaction in a shared list the caller is not a member of: it lands in the caller's private list", async () => {
      const strangersList = testApp.world.seedSharedList({ ownerId: STRANGER });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.post('/api/transaction').send(createBody({ listId: strangersList.id })).expect(201);

      const privateList = await testApp.world.lists.findPrivateList(OWNER);
      expect(response.body.listId).toBe(privateList?.id);
    });

    it('places the transaction in a shared list where the caller is an editor', async () => {
      const sharedList = testApp.world.seedSharedList({ ownerId: STRANGER, members: [[OWNER, 'editor']] });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.post('/api/transaction').send(createBody({ listId: sharedList.id })).expect(201);

      expect(response.body.listId).toBe(sharedList.id);
    });

    it('starts a recurring series when a recurrence is requested', async () => {
      const agent = await testApp.signedInAs(OWNER);
      const body = createBody({ recurrence: 'MONTHLY' });

      const response = await agent.post('/api/transaction').send(body).expect(201);

      expect(response.body.id).toBe(body.id);
      expect(response.body.recurringTransactionId).toEqual(expect.any(String));
      expect(testApp.world.recurringSeries.startedSeries).toEqual([{ firstTransactionId: body.id, frequency: 'MONTHLY' }]);
    });

    it('schedules a budget check for the category of a new expense', async () => {
      const agent = await testApp.signedInAs(OWNER);

      await agent.post('/api/transaction').send(createBody()).expect(201);

      expect(testApp.world.budgetMonitor.scheduledChecks).toEqual([{ userId: OWNER, categoryId: CATEGORY_ID }]);
    });

    it('schedules a budget check for the first expense of a new recurring series', async () => {
      const agent = await testApp.signedInAs(OWNER);

      await agent.post('/api/transaction').send(createBody({ recurrence: 'MONTHLY' })).expect(201);

      expect(testApp.world.budgetMonitor.scheduledChecks).toEqual([{ userId: OWNER, categoryId: CATEGORY_ID }]);
    });

    it('schedules no budget check for an income or for a retried id', async () => {
      const agent = await testApp.signedInAs(OWNER);
      const body = createBody();
      await agent.post('/api/transaction').send(createBody({ type: 'income' })).expect(201);
      await agent.post('/api/transaction').send(body).expect(201);

      await agent.post('/api/transaction').send(body).expect(200);

      expect(testApp.world.budgetMonitor.scheduledChecks).toEqual([{ userId: OWNER, categoryId: CATEGORY_ID }]);
    });
  });

  describe('PATCH /api/transaction/:id', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().patch(`/api/transaction/${crypto.randomUUID()}`).send({ amount: 5 }).expect(401);
    });

    it('answers 200 with the updated transaction, including a type change', async () => {
      const own = testApp.world.seedTransaction({ userId: OWNER, listId: 'l', description: 'Old' });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent
        .patch(`/api/transaction/${own.id}`)
        .send({ type: 'income', amount: 40, description: '  Salary  ', transactionDate: '2026-02-01' })
        .expect(200);

      expect(response.body).toMatchObject({
        id: own.id,
        type: 'income',
        amount: 40,
        description: 'Salary',
        transactionDate: '2026-02-01',
      });
    });

    it("answers 404 for another user's transaction and leaves it untouched", async () => {
      const strangers = testApp.world.seedTransaction({ userId: STRANGER, listId: 'l', amount: 10 });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.patch(`/api/transaction/${strangers.id}`).send({ amount: 1 }).expect(404);

      expect(response.body).toEqual({ message: 'Transaction not found' });
      expect((await testApp.world.transactions.findById(strangers.id))?.amount).toBe(10);
    });

    it('answers 422 "Category not found" when moving to a category the caller does not own', async () => {
      const own = testApp.world.seedTransaction({ userId: OWNER, listId: 'l' });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.patch(`/api/transaction/${own.id}`).send({ categoryId: 'not-mine' }).expect(422);

      expect(response.body).toEqual({ message: 'Category not found' });
    });

    it('answers 422 with "path: issue" for an invalid body', async () => {
      const own = testApp.world.seedTransaction({ userId: OWNER, listId: 'l' });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.patch(`/api/transaction/${own.id}`).send({ amount: -1 }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^amount: /) });
    });

    it('schedules a budget check for the category of the updated expense', async () => {
      testApp.world.seedCategory({ id: 'category-travel', ownerId: OWNER });
      const own = testApp.world.seedTransaction({ userId: OWNER, listId: 'l', categoryId: CATEGORY_ID });
      const agent = await testApp.signedInAs(OWNER);

      await agent.patch(`/api/transaction/${own.id}`).send({ categoryId: 'category-travel' }).expect(200);

      expect(testApp.world.budgetMonitor.scheduledChecks).toEqual([{ userId: OWNER, categoryId: 'category-travel' }]);
    });

    it('schedules no budget check when the update leaves an income or fails', async () => {
      const own = testApp.world.seedTransaction({ userId: OWNER, listId: 'l' });
      const strangers = testApp.world.seedTransaction({ userId: STRANGER, listId: 'l' });
      const agent = await testApp.signedInAs(OWNER);

      await agent.patch(`/api/transaction/${own.id}`).send({ type: 'income' }).expect(200);
      await agent.patch(`/api/transaction/${strangers.id}`).send({ amount: 1 }).expect(404);

      expect(testApp.world.budgetMonitor.scheduledChecks).toEqual([]);
    });
  });

  describe('DELETE /api/transaction/:id', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().delete(`/api/transaction/${crypto.randomUUID()}`).expect(401);
    });

    it('answers 204 and deletes the caller\'s transaction', async () => {
      const own = testApp.world.seedTransaction({ userId: OWNER, listId: 'l' });
      const agent = await testApp.signedInAs(OWNER);

      await agent.delete(`/api/transaction/${own.id}`).expect(204);

      expect(await testApp.world.transactions.findById(own.id)).toBeNull();
    });

    it('schedules no budget check after deleting an expense, like apps/web', async () => {
      const own = testApp.world.seedTransaction({ userId: OWNER, listId: 'l' });
      const agent = await testApp.signedInAs(OWNER);

      await agent.delete(`/api/transaction/${own.id}`).expect(204);

      expect(testApp.world.budgetMonitor.scheduledChecks).toEqual([]);
    });

    it("answers 404 for another user's transaction and keeps it", async () => {
      const strangers = testApp.world.seedTransaction({ userId: STRANGER, listId: 'l' });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.delete(`/api/transaction/${strangers.id}`).expect(404);

      expect(response.body).toEqual({ message: 'Transaction not found' });
      expect(await testApp.world.transactions.findById(strangers.id)).not.toBeNull();
    });
  });
});
