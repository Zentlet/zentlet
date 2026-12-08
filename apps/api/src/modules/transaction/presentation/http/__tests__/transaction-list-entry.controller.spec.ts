import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildTransactionHttpTestApp, type TransactionHttpTestApp } from '../../../testing/transaction-http-test-app';

const OWNER = 'owner-1';
const EDITOR = 'editor-1';
const VIEWER = 'viewer-1';
const STRANGER = 'stranger-1';

describe('TransactionListEntryController', () => {
  let testApp: TransactionHttpTestApp;

  beforeEach(async () => {
    testApp = await buildTransactionHttpTestApp();
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  const anonymous = () => request(testApp.app.getHttpServer());
  const seedTeamList = (currency = 'PEN') =>
    testApp.world.seedSharedList({ ownerId: OWNER, currency, members: [[EDITOR, 'editor'], [VIEWER, 'viewer']] });
  const listIdOf = async (transactionId: string) => (await testApp.world.transactions.findById(transactionId))?.listId;

  describe('GET /api/list/:id/entries', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().get(`/api/list/${crypto.randomUUID()}/entries`).expect(401);
    });

    it("answers 200 with every member's entries in the list, newest first, with author and category", async () => {
      const team = seedTeamList();
      testApp.world.seedCategory({ id: 'food', ownerId: EDITOR, name: 'Food', icon: '🍔', color: '#FDE68A' });
      const older = testApp.world.seedTransaction({
        userId: EDITOR,
        listId: team.id,
        categoryId: 'food',
        amount: 8,
        description: null,
        transactionDate: new Date('2026-01-01'),
      });
      const newer = testApp.world.seedTransaction({
        userId: OWNER,
        listId: team.id,
        categoryId: 'food',
        amount: 12,
        description: 'Dinner',
        transactionDate: new Date('2026-01-02'),
      });
      testApp.world.seedTransaction({ userId: OWNER, listId: 'another-list' });
      const agent = await testApp.signedInAs(VIEWER);

      const response = await agent.get(`/api/list/${team.id}/entries`).expect(200);

      const category = { id: 'food', name: 'Food', icon: '🍔', color: '#FDE68A' };
      expect(response.body).toEqual({
        items: [
          { id: newer.id, description: 'Dinner', amount: 12, type: 'expense', categoryId: 'food', transactionDate: '2026-01-02', authorId: OWNER, category },
          { id: older.id, description: '', amount: 8, type: 'expense', categoryId: 'food', transactionDate: '2026-01-01', authorId: EDITOR, category },
        ],
        nextCursor: null,
      });
    });

    it('pages with a cursor', async () => {
      const team = seedTeamList();
      const newest = testApp.world.seedTransaction({ userId: OWNER, listId: team.id, transactionDate: new Date('2026-01-03') });
      const oldest = testApp.world.seedTransaction({ userId: OWNER, listId: team.id, transactionDate: new Date('2026-01-01') });
      const agent = await testApp.signedInAs(OWNER);

      const firstPage = await agent.get(`/api/list/${team.id}/entries`).query({ limit: 1 }).expect(200);
      const secondPage = await agent
        .get(`/api/list/${team.id}/entries`)
        .query({ limit: 1, cursor: firstPage.body.nextCursor })
        .expect(200);

      expect(firstPage.body.items.map((item: { id: string }) => item.id)).toEqual([newest.id]);
      expect(secondPage.body).toEqual({ items: [expect.objectContaining({ id: oldest.id })], nextCursor: null });
    });

    it('answers 404 to a user who is not a member of the list', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(STRANGER);

      const response = await agent.get(`/api/list/${team.id}/entries`).expect(404);

      expect(response.body).toEqual({ message: 'List not found' });
    });

    it('answers 422 with "path: issue" for an invalid query', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.get(`/api/list/${team.id}/entries`).query({ limit: 201 }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^limit: /) });
    });

    it('answers 422 "Invalid cursor" for a cursor that does not decode', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.get(`/api/list/${team.id}/entries`).query({ cursor: 'garbage' }).expect(422);

      expect(response.body).toEqual({ message: 'Invalid cursor' });
    });
  });

  describe('POST /api/list/:id/entries', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().post(`/api/list/${crypto.randomUUID()}/entries`).send({ transactionIds: [crypto.randomUUID()] }).expect(401);
    });

    it("answers 200 with the number assigned and moves the editor's own transactions into the list", async () => {
      const team = seedTeamList();
      const first = testApp.world.seedTransaction({ userId: EDITOR, listId: 'private-editor' });
      const second = testApp.world.seedTransaction({ userId: EDITOR, listId: 'private-editor' });
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent
        .post(`/api/list/${team.id}/entries`)
        .send({ transactionIds: [first.id, second.id, first.id] })
        .expect(200);

      expect(response.body).toEqual({ assigned: 2 });
      expect(await listIdOf(first.id)).toBe(team.id);
      expect(await listIdOf(second.id)).toBe(team.id);
    });

    it('answers 403 to a viewer', async () => {
      const team = seedTeamList();
      const own = testApp.world.seedTransaction({ userId: VIEWER, listId: 'private-viewer' });
      const agent = await testApp.signedInAs(VIEWER);

      const response = await agent.post(`/api/list/${team.id}/entries`).send({ transactionIds: [own.id] }).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
      expect(await listIdOf(own.id)).toBe('private-viewer');
    });

    it('answers 404 to a user who is not a member of the list', async () => {
      const team = seedTeamList();
      const own = testApp.world.seedTransaction({ userId: STRANGER, listId: 'private-stranger' });
      const agent = await testApp.signedInAs(STRANGER);

      const response = await agent.post(`/api/list/${team.id}/entries`).send({ transactionIds: [own.id] }).expect(404);

      expect(response.body).toEqual({ message: 'List not found' });
      expect(await listIdOf(own.id)).toBe('private-stranger');
    });

    it("answers 409 when the shared list's currency differs from the caller's account currency", async () => {
      const team = seedTeamList('USD');
      const own = testApp.world.seedTransaction({ userId: EDITOR, listId: 'private-editor' });
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent.post(`/api/list/${team.id}/entries`).send({ transactionIds: [own.id] }).expect(409);

      expect(response.body).toEqual({ message: 'List currency differs from your account currency' });
    });

    it("answers 422 \"Transaction not found\" when any id is not the caller's, and moves none of them", async () => {
      const team = seedTeamList();
      const own = testApp.world.seedTransaction({ userId: EDITOR, listId: 'private-editor' });
      const someoneElses = testApp.world.seedTransaction({ userId: STRANGER, listId: 'private-stranger' });
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent
        .post(`/api/list/${team.id}/entries`)
        .send({ transactionIds: [own.id, someoneElses.id] })
        .expect(422);

      expect(response.body).toEqual({ message: 'Transaction not found' });
      expect(await listIdOf(own.id)).toBe('private-editor');
      expect(await listIdOf(someoneElses.id)).toBe('private-stranger');
    });

    it('answers 422 with "path: issue" for an invalid body', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.post(`/api/list/${team.id}/entries`).send({ transactionIds: [] }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^transactionIds: /) });
    });
  });

  describe('DELETE /api/list/:id/entries/:transactionId', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().delete(`/api/list/${crypto.randomUUID()}/entries/${crypto.randomUUID()}`).expect(401);
    });

    it("answers 204 when the author removes their own entry, returning it to the author's private list", async () => {
      const team = seedTeamList();
      const entry = testApp.world.seedTransaction({ userId: EDITOR, listId: team.id });
      const agent = await testApp.signedInAs(EDITOR);

      await agent.delete(`/api/list/${team.id}/entries/${entry.id}`).expect(204);

      const editorsPrivateList = await testApp.world.lists.findPrivateList(EDITOR);
      expect(await listIdOf(entry.id)).toBe(editorsPrivateList?.id);
    });

    it("answers 204 when the owner removes another member's entry, returning it to that member's private list", async () => {
      const team = seedTeamList();
      const entry = testApp.world.seedTransaction({ userId: EDITOR, listId: team.id });
      const agent = await testApp.signedInAs(OWNER);

      await agent.delete(`/api/list/${team.id}/entries/${entry.id}`).expect(204);

      const editorsPrivateList = await testApp.world.lists.findPrivateList(EDITOR);
      expect(await listIdOf(entry.id)).toBe(editorsPrivateList?.id);
    });

    it("answers 403 when an editor tries to remove another member's entry", async () => {
      const team = seedTeamList();
      const entry = testApp.world.seedTransaction({ userId: OWNER, listId: team.id });
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent.delete(`/api/list/${team.id}/entries/${entry.id}`).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
      expect(await listIdOf(entry.id)).toBe(team.id);
    });

    it('answers 403 for an entry of a private list', async () => {
      const privateList = await testApp.world.lists.ensurePrivateList(OWNER);
      const entry = testApp.world.seedTransaction({ userId: OWNER, listId: privateList.id });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.delete(`/api/list/${privateList.id}/entries/${entry.id}`).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
    });

    it('answers 404 to a user who is not a member of the list', async () => {
      const team = seedTeamList();
      const entry = testApp.world.seedTransaction({ userId: OWNER, listId: team.id });
      const agent = await testApp.signedInAs(STRANGER);

      const response = await agent.delete(`/api/list/${team.id}/entries/${entry.id}`).expect(404);

      expect(response.body).toEqual({ message: 'List not found' });
      expect(await listIdOf(entry.id)).toBe(team.id);
    });

    it('answers 422 "Transaction not found" for a transaction that is not in the list', async () => {
      const team = seedTeamList();
      const elsewhere = testApp.world.seedTransaction({ userId: OWNER, listId: 'another-list' });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.delete(`/api/list/${team.id}/entries/${elsewhere.id}`).expect(422);

      expect(response.body).toEqual({ message: 'Transaction not found' });
    });
  });
});
