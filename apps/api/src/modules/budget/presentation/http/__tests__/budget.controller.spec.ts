import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { CreateBudgetUseCase } from '../../../application/use-cases/create-budget/create-budget.use-case';
import { DeleteBudgetUseCase } from '../../../application/use-cases/delete-budget/delete-budget.use-case';
import { GetBudgetUseCase } from '../../../application/use-cases/get-budget/get-budget.use-case';
import { ListBudgetsUseCase } from '../../../application/use-cases/list-budgets/list-budgets.use-case';
import { ReplaceBudgetAlertsUseCase } from '../../../application/use-cases/replace-budget-alerts/replace-budget-alerts.use-case';
import { SetBudgetLimitUseCase } from '../../../application/use-cases/set-budget-limit/set-budget-limit.use-case';
import { BudgetRepository } from '../../../domain/budget/budget.repository';
import { BudgetAlertRepository } from '../../../domain/budget-alert/budget-alert.repository';
import { BudgetMonitor } from '../../../domain/budget-monitor';
import { BudgetLimitRepository } from '../../../domain/budget-limit/budget-limit.repository';
import { CategoryOwnershipPort } from '../../../domain/category-ownership.port';
import { ListPlacementPort } from '../../../domain/list-placement.port';
import { InMemoryBudgetAlertRepository } from '../../../infrastructure/budget-alert/in-memory-budget-alert.repository';
import { InMemoryBudgetLimitRepository } from '../../../infrastructure/budget-limit/in-memory-budget-limit.repository';
import { InMemoryBudgetRepository } from '../../../infrastructure/budget/in-memory-budget.repository';
import { InMemoryCategoryOwnershipAdapter } from '../../../infrastructure/in-memory-category-ownership.adapter';
import { InMemoryListPlacementAdapter } from '../../../infrastructure/in-memory-list-placement.adapter';
import { RecordingBudgetMonitor } from '../../../infrastructure/recording-budget-monitor';
import { BudgetController } from '../budget.controller';

const OWNER_ID = 'user-1';
const STRANGER_ID = 'user-2';
const CATEGORY_ID = 'food';
const LIST_ID = '0b6f2c7e-3f0a-4a51-9d1e-6c1f0f7a2b10';
const OTHER_LIST_ID = '7d1c9a40-52b8-4f3e-8a6b-2f4d5e6c7a81';
const BUDGET_ID = '5a8e3c1d-9b7f-4e2a-8c6d-1f0e9d8c7b6a';
const SECOND_BUDGET_ID = 'c2d4e6f8-1a3b-4c5d-8e7f-9a0b1c2d3e4f';

type Agent = Awaited<ReturnType<HttpTestApp['signedInAs']>>;

function budgetBody(overrides: Record<string, unknown> = {}) {
  return {
    id: BUDGET_ID,
    categoryId: CATEGORY_ID,
    listId: LIST_ID,
    periodUnit: 'month',
    periodCount: 1,
    startDate: '2026-09-01',
    amount: 600,
    ...overrides,
  };
}

describe('BudgetController', () => {
  let testApp: HttpTestApp;
  let categoryOwnership: InMemoryCategoryOwnershipAdapter;
  let listPlacement: InMemoryListPlacementAdapter;
  let budgetMonitor: RecordingBudgetMonitor;
  let owner: Agent;
  let stranger: Agent;

  beforeEach(async () => {
    categoryOwnership = new InMemoryCategoryOwnershipAdapter();
    listPlacement = new InMemoryListPlacementAdapter();
    budgetMonitor = new RecordingBudgetMonitor();
    categoryOwnership.seedOwnedCategory(CATEGORY_ID, OWNER_ID);
    listPlacement.seedAcceptedList(LIST_ID, OWNER_ID);
    listPlacement.seedAcceptedList(OTHER_LIST_ID, OWNER_ID);

    testApp = await buildHttpTestApp({
      controllers: [BudgetController],
      providers: [
        ListBudgetsUseCase,
        CreateBudgetUseCase,
        DeleteBudgetUseCase,
        GetBudgetUseCase,
        ReplaceBudgetAlertsUseCase,
        SetBudgetLimitUseCase,
        { provide: BudgetRepository, useValue: new InMemoryBudgetRepository() },
        { provide: BudgetLimitRepository, useValue: new InMemoryBudgetLimitRepository() },
        { provide: BudgetAlertRepository, useValue: new InMemoryBudgetAlertRepository() },
        { provide: CategoryOwnershipPort, useValue: categoryOwnership },
        { provide: ListPlacementPort, useValue: listPlacement },
        { provide: BudgetMonitor, useValue: budgetMonitor },
      ],
    });
    owner = await testApp.signedInAs(OWNER_ID);
    stranger = await testApp.signedInAs(STRANGER_ID);
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  const anonymous = () => request(testApp.app.getHttpServer());

  describe('GET /api/budget', () => {
    it('rejects a request without a session with 401', async () => {
      const response = await anonymous().get('/api/budget').expect(401);

      expect(response.body).toMatchObject({ message: 'Unauthorized' });
    });

    it('lists only the signed-in user budgets in the apps/web shape', async () => {
      await owner.post('/api/budget').send(budgetBody()).expect(201);

      const ownList = await owner.get('/api/budget').expect(200);
      const strangerList = await stranger.get('/api/budget').expect(200);

      expect(ownList.body).toEqual([
        {
          id: BUDGET_ID,
          categoryId: CATEGORY_ID,
          listId: LIST_ID,
          kind: 'recurring',
          periodUnit: 'month',
          periodCount: 1,
          startDate: '2026-09-01',
          limits: [{ effectiveFrom: '2026-09-01', amount: 600 }],
        },
      ]);
      expect(strangerList.body).toEqual([]);
    });
  });

  describe('POST /api/budget', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().post('/api/budget').send(budgetBody()).expect(401);
    });

    it('schedules no budget check on create, like apps/web', async () => {
      await owner.post('/api/budget').send(budgetBody()).expect(201);

      expect(budgetMonitor.scheduledChecks).toEqual([]);
    });

    it('creates the budget with 201 and answers 200 with the same budget on a retry', async () => {
      const created = await owner.post('/api/budget').send(budgetBody({ kind: 'once' })).expect(201);
      const retried = await owner.post('/api/budget').send(budgetBody({ kind: 'once', amount: 999 })).expect(200);

      expect(created.body).toEqual({
        id: BUDGET_ID,
        categoryId: CATEGORY_ID,
        listId: LIST_ID,
        kind: 'once',
        periodUnit: 'month',
        periodCount: 1,
        startDate: '2026-09-01',
        limits: [{ effectiveFrom: '2026-09-01', amount: 600 }],
      });
      expect(retried.body).toEqual(created.body);
    });

    it('answers 422 with the first issue when the start date is not a period start', async () => {
      const response = await owner.post('/api/budget').send(budgetBody({ startDate: '2026-09-15' })).expect(422);

      expect(response.body).toEqual({ message: 'startDate: Debe ser el inicio de un periodo' });
    });

    it('answers 422 when the period is not supported', async () => {
      const response = await owner.post('/api/budget').send(budgetBody({ periodCount: 2 })).expect(422);

      expect(response.body).toEqual({ message: 'periodCount: Periodo no admitido' });
    });

    it('answers 409 when the id already belongs to another user', async () => {
      await owner.post('/api/budget').send(budgetBody()).expect(201);
      categoryOwnership.seedOwnedCategory(CATEGORY_ID, STRANGER_ID);
      listPlacement.seedAcceptedList(LIST_ID, STRANGER_ID);

      const response = await stranger.post('/api/budget').send(budgetBody()).expect(409);

      expect(response.body).toEqual({ message: 'Budget id already in use' });
    });

    it('answers 422 when the category is not the user category', async () => {
      const response = await owner.post('/api/budget').send(budgetBody({ categoryId: 'someone-else' })).expect(422);

      expect(response.body).toEqual({ message: 'Category not found' });
    });

    it('answers 422 when the list does not accept a budget from the user', async () => {
      categoryOwnership.seedOwnedCategory(CATEGORY_ID, STRANGER_ID);

      const response = await stranger.post('/api/budget').send(budgetBody()).expect(422);

      expect(response.body).toEqual({ message: 'List not found' });
    });

    it('answers 409 when the category already has a budget in that list', async () => {
      await owner.post('/api/budget').send(budgetBody()).expect(201);

      const response = await owner.post('/api/budget').send(budgetBody({ id: SECOND_BUDGET_ID })).expect(409);

      expect(response.body).toEqual({ message: 'Category already has a budget in this list' });
    });
  });

  describe('DELETE /api/budget/:id', () => {
    beforeEach(async () => {
      await owner.post('/api/budget').send(budgetBody()).expect(201);
    });

    it('rejects a request without a session with 401', async () => {
      await anonymous().delete(`/api/budget/${BUDGET_ID}`).expect(401);
    });

    it('deletes the budget with 204 and an empty body', async () => {
      const response = await owner.delete(`/api/budget/${BUDGET_ID}`).expect(204);

      expect(response.text).toBe('');
      const remaining = await owner.get('/api/budget').expect(200);
      expect(remaining.body).toEqual([]);
    });

    it('answers 404 for a budget of another user and keeps it', async () => {
      const response = await stranger.delete(`/api/budget/${BUDGET_ID}`).expect(404);

      expect(response.body).toEqual({ message: 'Budget not found' });
      const remaining = await owner.get('/api/budget').expect(200);
      expect(remaining.body).toHaveLength(1);
    });
  });

  describe('GET /api/budget/:id/alerts', () => {
    beforeEach(async () => {
      await owner.post('/api/budget').send(budgetBody()).expect(201);
    });

    it('rejects a request without a session with 401', async () => {
      await anonymous().get(`/api/budget/${BUDGET_ID}/alerts`).expect(401);
    });

    it('lists the alerts of the budget, starting with the default 80% alert', async () => {
      const response = await owner.get(`/api/budget/${BUDGET_ID}/alerts`).expect(200);

      expect(response.body).toEqual([{ id: expect.any(String), kind: 'percent', value: 80 }]);
    });

    it('answers 404 for a budget of another user', async () => {
      const response = await stranger.get(`/api/budget/${BUDGET_ID}/alerts`).expect(404);

      expect(response.body).toEqual({ message: 'Budget not found' });
    });
  });

  describe('PUT /api/budget/:id/alerts', () => {
    beforeEach(async () => {
      await owner.post('/api/budget').send(budgetBody()).expect(201);
    });

    it('rejects a request without a session with 401', async () => {
      await anonymous().put(`/api/budget/${BUDGET_ID}/alerts`).send({ alerts: [] }).expect(401);
    });

    it('replaces the alerts and answers them with 200', async () => {
      const alerts = [
        { kind: 'amount', value: 500 },
        { kind: 'percent', value: 50 },
      ];

      const response = await owner.put(`/api/budget/${BUDGET_ID}/alerts`).send({ alerts }).expect(200);

      expect(response.body).toEqual([
        { id: expect.any(String), kind: 'amount', value: 500 },
        { id: expect.any(String), kind: 'percent', value: 50 },
      ]);
    });

    it('schedules a budget check for the budget category after replacing the alerts', async () => {
      await owner.put(`/api/budget/${BUDGET_ID}/alerts`).send({ alerts: [{ kind: 'percent', value: 50 }] }).expect(200);

      expect(budgetMonitor.scheduledChecks).toEqual([{ userId: OWNER_ID, categoryId: CATEGORY_ID }]);
    });

    it('schedules no check when the alerts are rejected', async () => {
      await owner.put(`/api/budget/${BUDGET_ID}/alerts`).send({ alerts: [{ kind: 'amount', value: 600 }] }).expect(422);
      await stranger.put(`/api/budget/${BUDGET_ID}/alerts`).send({ alerts: [{ kind: 'percent', value: 50 }] }).expect(404);

      expect(budgetMonitor.scheduledChecks).toEqual([]);
    });

    it('answers 422 with the first issue when a percent alert is out of range', async () => {
      const response = await owner
        .put(`/api/budget/${BUDGET_ID}/alerts`)
        .send({ alerts: [{ kind: 'percent', value: 100 }] })
        .expect(422);

      expect(response.body).toEqual({ message: 'alerts.0.value: Porcentaje entre 1 y 99' });
    });

    it('answers 422 when an alert is not below the budget limit', async () => {
      const response = await owner
        .put(`/api/budget/${BUDGET_ID}/alerts`)
        .send({ alerts: [{ kind: 'amount', value: 600 }] })
        .expect(422);

      expect(response.body).toEqual({ message: 'alerts: must be below the budget limit' });
    });

    it('answers 404 for a budget of another user', async () => {
      const response = await stranger
        .put(`/api/budget/${BUDGET_ID}/alerts`)
        .send({ alerts: [{ kind: 'percent', value: 50 }] })
        .expect(404);

      expect(response.body).toEqual({ message: 'Budget not found' });
    });
  });

  describe('PUT /api/budget/:id/limits/:effectiveFrom', () => {
    beforeEach(async () => {
      await owner.post('/api/budget').send(budgetBody()).expect(201);
    });

    it('rejects a request without a session with 401', async () => {
      await anonymous().put(`/api/budget/${BUDGET_ID}/limits/2026-10-01`).send({ amount: 800 }).expect(401);
    });

    it('sets the limit and answers the whole budget with 200', async () => {
      const response = await owner.put(`/api/budget/${BUDGET_ID}/limits/2026-10-01`).send({ amount: 800 }).expect(200);

      expect(response.body).toEqual({
        id: BUDGET_ID,
        categoryId: CATEGORY_ID,
        listId: LIST_ID,
        kind: 'recurring',
        periodUnit: 'month',
        periodCount: 1,
        startDate: '2026-09-01',
        limits: [
          { effectiveFrom: '2026-09-01', amount: 600 },
          { effectiveFrom: '2026-10-01', amount: 800 },
        ],
      });
    });

    it('schedules a budget check for the budget category after setting the limit', async () => {
      await owner.put(`/api/budget/${BUDGET_ID}/limits/2026-10-01`).send({ amount: 800 }).expect(200);

      expect(budgetMonitor.scheduledChecks).toEqual([{ userId: OWNER_ID, categoryId: CATEGORY_ID }]);
    });

    it('schedules no check when the limit is rejected', async () => {
      await owner.put(`/api/budget/${BUDGET_ID}/limits/2026-10-15`).send({ amount: 800 }).expect(422);
      await stranger.put(`/api/budget/${BUDGET_ID}/limits/2026-10-01`).send({ amount: 800 }).expect(404);

      expect(budgetMonitor.scheduledChecks).toEqual([]);
    });

    it('answers 422 "Invalid period start" for a malformed date before looking at the body', async () => {
      const response = await owner.put(`/api/budget/${BUDGET_ID}/limits/2026-02-30`).send({ amount: -1 }).expect(422);

      expect(response.body).toEqual({ message: 'Invalid period start' });
    });

    it('answers 422 with the first issue for an invalid amount', async () => {
      const response = await owner.put(`/api/budget/${BUDGET_ID}/limits/2026-10-01`).send({ amount: -1 }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^amount: /) });
    });

    it('answers 422 when the date is not the start of a period', async () => {
      const response = await owner.put(`/api/budget/${BUDGET_ID}/limits/2026-10-15`).send({ amount: 800 }).expect(422);

      expect(response.body).toEqual({ message: 'Invalid period start' });
    });

    it('answers 422 when the limit starts before the budget', async () => {
      const response = await owner.put(`/api/budget/${BUDGET_ID}/limits/2026-08-01`).send({ amount: 800 }).expect(422);

      expect(response.body).toEqual({ message: 'Limit before budget start' });
    });

    it('answers 422 when a one-time budget gets a limit for another period', async () => {
      await owner
        .post('/api/budget')
        .send(budgetBody({ id: SECOND_BUDGET_ID, listId: OTHER_LIST_ID, kind: 'once' }))
        .expect(201);

      const response = await owner
        .put(`/api/budget/${SECOND_BUDGET_ID}/limits/2026-10-01`)
        .send({ amount: 800 })
        .expect(422);

      expect(response.body).toEqual({ message: 'One-time budget has a single period' });
    });

    it('answers 404 for a budget of another user', async () => {
      const response = await stranger.put(`/api/budget/${BUDGET_ID}/limits/2026-10-01`).send({ amount: 800 }).expect(404);

      expect(response.body).toEqual({ message: 'Budget not found' });
    });
  });
});
