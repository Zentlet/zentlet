import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildTransactionHttpTestApp, type TransactionHttpTestApp } from '../../../testing/transaction-http-test-app';

const OWNER = 'owner-1';
const EDITOR = 'editor-1';
const VIEWER = 'viewer-1';
const STRANGER = 'stranger-1';

function createBody(overrides: Record<string, unknown> = {}) {
  return { id: crypto.randomUUID(), name: 'Trip', icon: '🏔️', color: '#D6E8F7', ...overrides };
}

describe('TransactionListController', () => {
  let testApp: TransactionHttpTestApp;

  beforeEach(async () => {
    testApp = await buildTransactionHttpTestApp();
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  const anonymous = () => request(testApp.app.getHttpServer());
  const seedTeamList = () =>
    testApp.world.seedSharedList({ ownerId: OWNER, name: 'Team', members: [[EDITOR, 'editor'], [VIEWER, 'viewer']] });

  describe('GET /api/list', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().get('/api/list').expect(401);
    });

    it("answers 200 with the caller's private list first, then the shared lists they belong to, with totals", async () => {
      const team = seedTeamList();
      testApp.world.seedSharedList({ ownerId: STRANGER, name: 'Not mine' });
      testApp.world.seedTransaction({ userId: OWNER, listId: team.id, amount: 30 });
      testApp.world.seedTransaction({ userId: EDITOR, listId: team.id, amount: 20, type: 'income' });
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent.get('/api/list').expect(200);

      const privateList = await testApp.world.lists.findPrivateList(EDITOR);
      expect(response.body).toEqual([
        {
          id: privateList?.id,
          name: 'Private list',
          icon: '🔒',
          color: '#E2E8F0',
          description: null,
          currency: 'PEN',
          role: 'owner',
          memberCount: 1,
          isPrivate: true,
          count: 0,
          expenseTotal: 0,
          incomeTotal: 0,
        },
        {
          id: team.id,
          name: 'Team',
          icon: '👥',
          color: '#D6E8F7',
          description: null,
          currency: 'PEN',
          role: 'editor',
          memberCount: 3,
          isPrivate: false,
          count: 2,
          expenseTotal: 30,
          incomeTotal: 20,
        },
      ]);
    });
  });

  describe('POST /api/list', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().post('/api/list').send(createBody()).expect(401);
    });

    it("answers 201 with an empty overview in the caller's account currency", async () => {
      testApp.world.accountCurrency.seedAccountCurrency(OWNER, 'USD');
      const agent = await testApp.signedInAs(OWNER);
      const body = createBody({ description: ' Shared trip ' });

      const response = await agent.post('/api/list').send(body).expect(201);

      expect(response.body).toEqual({
        id: body.id,
        name: 'Trip',
        icon: '🏔️',
        color: '#D6E8F7',
        description: 'Shared trip',
        currency: 'USD',
        role: 'owner',
        memberCount: 1,
        isPrivate: false,
        count: 0,
        expenseTotal: 0,
        incomeTotal: 0,
      });
    });

    it('answers 200 with the existing list when the same id is retried', async () => {
      const agent = await testApp.signedInAs(OWNER);
      const body = createBody();
      await agent.post('/api/list').send(body).expect(201);

      const response = await agent.post('/api/list').send({ ...body, name: 'Renamed' }).expect(200);

      expect(response.body).toMatchObject({ id: body.id, name: 'Trip' });
    });

    it('answers 409 when the id already belongs to another user', async () => {
      const strangersList = testApp.world.seedSharedList({ ownerId: STRANGER });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.post('/api/list').send(createBody({ id: strangersList.id })).expect(409);

      expect(response.body).toEqual({ message: 'List id already in use' });
    });

    it('answers 422 with "path: issue" for an invalid body', async () => {
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.post('/api/list').send(createBody({ name: '   ' })).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^name: /) });
    });
  });

  describe('GET /api/list/:id', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().get(`/api/list/${crypto.randomUUID()}`).expect(401);
    });

    it('answers 200 with the detail: role, totals, category breakdown and member breakdown', async () => {
      const team = seedTeamList();
      testApp.world.seedCategory({ id: 'food', ownerId: OWNER, name: 'Food', icon: '🍔', color: '#FDE68A' });
      testApp.world.seedProfile(OWNER, 'Olivia', 'https://img/olivia.png');
      testApp.world.seedProfile(EDITOR, 'Ed');
      testApp.world.seedProfile(VIEWER, 'Vi');
      testApp.world.seedTransaction({ userId: OWNER, listId: team.id, categoryId: 'food', amount: 30 });
      testApp.world.seedTransaction({ userId: EDITOR, listId: team.id, categoryId: 'food', amount: 15, type: 'income' });
      const agent = await testApp.signedInAs(VIEWER);

      const response = await agent.get(`/api/list/${team.id}`).expect(200);

      expect(response.body).toEqual({
        id: team.id,
        name: 'Team',
        icon: '👥',
        color: '#D6E8F7',
        description: null,
        currency: 'PEN',
        role: 'viewer',
        memberCount: 3,
        isPrivate: false,
        count: 2,
        expenseTotal: 30,
        incomeTotal: 15,
        byCategory: [{ id: 'food', name: 'Food', icon: '🍔', color: '#FDE68A', expense: 30, income: 15 }],
        members: [
          { userId: OWNER, name: 'Olivia', image: 'https://img/olivia.png', role: 'owner', expense: 30, income: 0, count: 1 },
          { userId: EDITOR, name: 'Ed', image: null, role: 'editor', expense: 0, income: 15, count: 1 },
          { userId: VIEWER, name: 'Vi', image: null, role: 'viewer', expense: 0, income: 0, count: 0 },
        ],
      });
    });

    it('answers 404 to a user who is not a member of the list', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(STRANGER);

      const response = await agent.get(`/api/list/${team.id}`).expect(404);

      expect(response.body).toEqual({ message: 'List not found' });
    });
  });

  describe('PATCH /api/list/:id', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().patch(`/api/list/${crypto.randomUUID()}`).send({ name: 'X' }).expect(401);
    });

    it('answers 204 and applies the owner\'s changes', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      await agent.patch(`/api/list/${team.id}`).send({ name: 'Renamed', description: 'Notes' }).expect(204);

      expect(await testApp.world.lists.findById(team.id)).toMatchObject({ name: 'Renamed', description: 'Notes', icon: '👥' });
    });

    it('answers 403 to an editor and leaves the list unchanged', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent.patch(`/api/list/${team.id}`).send({ name: 'Hijacked' }).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
      expect((await testApp.world.lists.findById(team.id))?.name).toBe('Team');
    });

    it("answers 403 when the owner tries to edit their private list", async () => {
      const privateList = await testApp.world.lists.ensurePrivateList(OWNER);
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.patch(`/api/list/${privateList.id}`).send({ name: 'Mine' }).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
    });

    it('answers 404 to a user who is not a member of the list', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(STRANGER);

      const response = await agent.patch(`/api/list/${team.id}`).send({ name: 'X' }).expect(404);

      expect(response.body).toEqual({ message: 'List not found' });
    });

    it('answers 422 with "path: issue" for an invalid body', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.patch(`/api/list/${team.id}`).send({ color: '' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^color: /) });
    });
  });

  describe('DELETE /api/list/:id', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().delete(`/api/list/${crypto.randomUUID()}`).expect(401);
    });

    it('answers 204 and deletes the list together with its transactions', async () => {
      const team = seedTeamList();
      const inList = testApp.world.seedTransaction({ userId: EDITOR, listId: team.id });
      const agent = await testApp.signedInAs(OWNER);

      await agent.delete(`/api/list/${team.id}`).expect(204);

      expect(await testApp.world.lists.findById(team.id)).toBeNull();
      expect(await testApp.world.transactions.findById(inList.id)).toBeNull();
    });

    it('answers 403 to a viewer and keeps the list', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(VIEWER);

      const response = await agent.delete(`/api/list/${team.id}`).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
      expect(await testApp.world.lists.findById(team.id)).not.toBeNull();
    });

    it('answers 403 when the owner tries to delete their private list', async () => {
      const privateList = await testApp.world.lists.ensurePrivateList(OWNER);
      const agent = await testApp.signedInAs(OWNER);

      await agent.delete(`/api/list/${privateList.id}`).expect(403);

      expect(await testApp.world.lists.findById(privateList.id)).not.toBeNull();
    });

    it('answers 404 to a user who is not a member of the list', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(STRANGER);

      const response = await agent.delete(`/api/list/${team.id}`).expect(404);

      expect(response.body).toEqual({ message: 'List not found' });
    });
  });
});
