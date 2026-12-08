import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildTransactionHttpTestApp, type TransactionHttpTestApp } from '../../../testing/transaction-http-test-app';

const OWNER = 'owner-1';
const EDITOR = 'editor-1';
const VIEWER = 'viewer-1';
const STRANGER = 'stranger-1';

describe('TransactionListMemberController', () => {
  let testApp: TransactionHttpTestApp;

  beforeEach(async () => {
    testApp = await buildTransactionHttpTestApp();
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  const anonymous = () => request(testApp.app.getHttpServer());
  const seedTeamList = () =>
    testApp.world.seedSharedList({ ownerId: OWNER, members: [[EDITOR, 'editor'], [VIEWER, 'viewer']] });
  const roleOf = async (listId: string, userId: string) => (await testApp.world.members.find(listId, userId))?.role ?? null;

  describe('PATCH /api/list/:id/members/:userId', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().patch(`/api/list/${crypto.randomUUID()}/members/${VIEWER}`).send({ role: 'editor' }).expect(401);
    });

    it("answers 204 and changes the member's role when the owner asks", async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      await agent.patch(`/api/list/${team.id}/members/${VIEWER}`).send({ role: 'editor' }).expect(204);

      expect(await roleOf(team.id, VIEWER)).toBe('editor');
    });

    it('answers 403 to an editor and leaves the role unchanged', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent.patch(`/api/list/${team.id}/members/${VIEWER}`).send({ role: 'editor' }).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
      expect(await roleOf(team.id, VIEWER)).toBe('viewer');
    });

    it("answers 403 when targeting the owner's own membership", async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.patch(`/api/list/${team.id}/members/${OWNER}`).send({ role: 'viewer' }).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
    });

    it('answers 404 "Member not found" for a user who is not in the list', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.patch(`/api/list/${team.id}/members/${STRANGER}`).send({ role: 'viewer' }).expect(404);

      expect(response.body).toEqual({ message: 'Member not found' });
    });

    it('answers 404 "List not found" to a caller who is not a member', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(STRANGER);

      const response = await agent.patch(`/api/list/${team.id}/members/${VIEWER}`).send({ role: 'editor' }).expect(404);

      expect(response.body).toEqual({ message: 'List not found' });
    });

    it('answers 422 with "path: issue" for an invalid body', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.patch(`/api/list/${team.id}/members/${VIEWER}`).send({ role: 'owner' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^role: /) });
    });
  });

  describe('DELETE /api/list/:id/members/:userId', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().delete(`/api/list/${crypto.randomUUID()}/members/${VIEWER}`).expect(401);
    });

    it("answers 204 when the owner removes a member, returning only that member's entries to their private list", async () => {
      const team = seedTeamList();
      const editorsEntry = testApp.world.seedTransaction({ userId: EDITOR, listId: team.id });
      const ownersEntry = testApp.world.seedTransaction({ userId: OWNER, listId: team.id });
      const agent = await testApp.signedInAs(OWNER);

      await agent.delete(`/api/list/${team.id}/members/${EDITOR}`).expect(204);

      const editorsPrivateList = await testApp.world.lists.findPrivateList(EDITOR);
      expect(await roleOf(team.id, EDITOR)).toBeNull();
      expect((await testApp.world.transactions.findById(editorsEntry.id))?.listId).toBe(editorsPrivateList?.id);
      expect((await testApp.world.transactions.findById(ownersEntry.id))?.listId).toBe(team.id);
    });

    it('answers 204 when a member leaves, also returning their entries to their private list', async () => {
      const team = seedTeamList();
      const viewersEntry = testApp.world.seedTransaction({ userId: VIEWER, listId: team.id });
      const agent = await testApp.signedInAs(VIEWER);

      await agent.delete(`/api/list/${team.id}/members/${VIEWER}`).expect(204);

      const viewersPrivateList = await testApp.world.lists.findPrivateList(VIEWER);
      expect(await roleOf(team.id, VIEWER)).toBeNull();
      expect((await testApp.world.transactions.findById(viewersEntry.id))?.listId).toBe(viewersPrivateList?.id);
    });

    it('answers 409 when the owner tries to leave', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.delete(`/api/list/${team.id}/members/${OWNER}`).expect(409);

      expect(response.body).toEqual({ message: 'The owner cannot leave the list' });
    });

    it('answers 403 when an editor tries to remove another member', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent.delete(`/api/list/${team.id}/members/${VIEWER}`).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
      expect(await roleOf(team.id, VIEWER)).toBe('viewer');
    });

    it('answers 404 "Member not found" for a user who is not in the list', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.delete(`/api/list/${team.id}/members/${STRANGER}`).expect(404);

      expect(response.body).toEqual({ message: 'Member not found' });
    });

    it('answers 404 "List not found" to a caller who is not a member', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(STRANGER);

      const response = await agent.delete(`/api/list/${team.id}/members/${VIEWER}`).expect(404);

      expect(response.body).toEqual({ message: 'List not found' });
    });
  });
});
