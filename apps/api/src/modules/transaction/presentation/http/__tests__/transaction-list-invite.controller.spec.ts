import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildTransactionHttpTestApp, type TransactionHttpTestApp } from '../../../testing/transaction-http-test-app';

const OWNER = 'owner-1';
const EDITOR = 'editor-1';
const STRANGER = 'stranger-1';
const INVITE_EMAILS_PER_DAY = 20;

describe('TransactionListInviteController', () => {
  let testApp: TransactionHttpTestApp;

  beforeEach(async () => {
    testApp = await buildTransactionHttpTestApp();
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  const anonymous = () => request(testApp.app.getHttpServer());
  const seedTeamList = () => testApp.world.seedSharedList({ ownerId: OWNER, name: 'Team', members: [[EDITOR, 'editor']] });

  describe('GET /api/list/:id/invites', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().get(`/api/list/${crypto.randomUUID()}/invites`).expect(401);
    });

    it("answers 200 with the list's active invites, serialized like apps/web", async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);
      const created = await agent.post(`/api/list/${team.id}/invites`).send({ role: 'viewer' }).expect(201);
      testApp.world.seedInvite({ listId: team.id, token: 'revoked-token-0001', revokedAt: new Date('2026-01-02') });

      const response = await agent.get(`/api/list/${team.id}/invites`).expect(200);

      expect(response.body).toEqual([
        {
          id: created.body.id,
          role: 'viewer',
          email: null,
          expiresAt: created.body.expiresAt,
          createdAt: created.body.createdAt,
        },
      ]);
    });

    it('answers 403 to a member who is not the owner', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent.get(`/api/list/${team.id}/invites`).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
    });

    it('answers 404 to a user who is not a member of the list', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(STRANGER);

      const response = await agent.get(`/api/list/${team.id}/invites`).expect(404);

      expect(response.body).toEqual({ message: 'List not found' });
    });
  });

  describe('POST /api/list/:id/invites', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().post(`/api/list/${crypto.randomUUID()}/invites`).send({ role: 'editor' }).expect(401);
    });

    it('answers 201 with the invite and its one-time token, which another user can then accept', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.post(`/api/list/${team.id}/invites`).send({ role: 'editor' }).expect(201);

      expect(response.body).toEqual({
        id: expect.any(String),
        role: 'editor',
        email: null,
        expiresAt: expect.any(String),
        createdAt: expect.any(String),
        token: expect.any(String),
      });
      const joiner = await testApp.signedInAs('joiner-1');
      await joiner.post(`/api/list-invite/${response.body.token}`).expect(200, { listId: team.id, joined: true });
    });

    it('answers 403 to a member who is not the owner', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent.post(`/api/list/${team.id}/invites`).send({ role: 'editor' }).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
    });

    it('answers 403 for a private list', async () => {
      const privateList = await testApp.world.lists.ensurePrivateList(OWNER);
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.post(`/api/list/${privateList.id}/invites`).send({ role: 'viewer' }).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
    });

    it('answers 404 to a user who is not a member of the list', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(STRANGER);

      const response = await agent.post(`/api/list/${team.id}/invites`).send({ role: 'viewer' }).expect(404);

      expect(response.body).toEqual({ message: 'List not found' });
    });

    it('answers 422 with "path: issue" for an invalid body', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.post(`/api/list/${team.id}/invites`).send({ role: 'owner' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^role: /) });
    });
  });

  describe('POST /api/list/:id/invites/email', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous()
        .post(`/api/list/${crypto.randomUUID()}/invites/email`)
        .send({ role: 'viewer', email: 'friend@example.com' })
        .expect(401);
    });

    it('answers 201 with the invite and emails the invite link to the normalized address', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent
        .post(`/api/list/${team.id}/invites/email`)
        .send({ role: 'viewer', email: '  Friend@Example.COM ' })
        .expect(201);

      expect(response.body).toEqual({
        id: expect.any(String),
        role: 'viewer',
        email: 'friend@example.com',
        expiresAt: expect.any(String),
        createdAt: expect.any(String),
      });
      expect(testApp.world.inviteMailer.sent).toEqual([
        { to: 'friend@example.com', token: expect.any(String), inviterName: OWNER, listName: 'Team', locale: 'es' },
      ]);
    });

    it('answers 502 when the email cannot be sent and revokes the invite it created', async () => {
      const team = seedTeamList();
      testApp.world.inviteMailer.deliverySucceeds = false;
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent
        .post(`/api/list/${team.id}/invites/email`)
        .send({ role: 'viewer', email: 'friend@example.com', locale: 'en' })
        .expect(502);

      expect(response.body).toEqual({ message: 'The invite email could not be sent' });
      await agent.get(`/api/list/${team.id}/invites`).expect(200, []);
    });

    it('answers 403 to a member who is not the owner and sends nothing', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent
        .post(`/api/list/${team.id}/invites/email`)
        .send({ role: 'viewer', email: 'friend@example.com' })
        .expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
      expect(testApp.world.inviteMailer.sent).toEqual([]);
    });

    it('answers 404 to a user who is not a member of the list', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(STRANGER);

      const response = await agent
        .post(`/api/list/${team.id}/invites/email`)
        .send({ role: 'viewer', email: 'friend@example.com' })
        .expect(404);

      expect(response.body).toEqual({ message: 'List not found' });
    });

    it('answers 422 with "path: issue" for an invalid body', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.post(`/api/list/${team.id}/invites/email`).send({ role: 'viewer', email: 'nope' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^email: /) });
    });

    it('answers 429 with Retry-After once the caller exceeds 20 invite emails in a day', async () => {
      const team = seedTeamList();
      const agent = await testApp.signedInAs(OWNER);
      for (let attempt = 0; attempt < INVITE_EMAILS_PER_DAY; attempt += 1) {
        await agent.post(`/api/list/${team.id}/invites/email`).send({ role: 'viewer', email: `f${attempt}@example.com` }).expect(201);
      }

      const response = await agent
        .post(`/api/list/${team.id}/invites/email`)
        .send({ role: 'viewer', email: 'one-more@example.com' })
        .expect(429);

      expect(response.body).toEqual({ message: 'Too many invite emails' });
      expect(response.headers['retry-after']).toBe('86400');
      expect(testApp.world.inviteMailer.sent).toHaveLength(INVITE_EMAILS_PER_DAY);
    });
  });

  describe('DELETE /api/list/:id/invites/:inviteId', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().delete(`/api/list/${crypto.randomUUID()}/invites/${crypto.randomUUID()}`).expect(401);
    });

    it('answers 204 and the invite stops being listed', async () => {
      const team = seedTeamList();
      const inviteId = testApp.world.seedInvite({ listId: team.id, token: 'active-token-00001' });
      const agent = await testApp.signedInAs(OWNER);

      await agent.delete(`/api/list/${team.id}/invites/${inviteId}`).expect(204);

      await agent.get(`/api/list/${team.id}/invites`).expect(200, []);
    });

    it('answers 410 for an invite that was already revoked', async () => {
      const team = seedTeamList();
      const inviteId = testApp.world.seedInvite({ listId: team.id, token: 'revoked-token-0001', revokedAt: new Date('2026-01-02') });
      const agent = await testApp.signedInAs(OWNER);

      const response = await agent.delete(`/api/list/${team.id}/invites/${inviteId}`).expect(410);

      expect(response.body).toEqual({ message: 'Invite is invalid or expired' });
    });

    it('answers 403 to a member who is not the owner and keeps the invite usable', async () => {
      const team = seedTeamList();
      const inviteId = testApp.world.seedInvite({ listId: team.id, token: 'active-token-00001' });
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent.delete(`/api/list/${team.id}/invites/${inviteId}`).expect(403);

      expect(response.body).toEqual({ message: 'Not allowed in this list' });
      const joiner = await testApp.signedInAs('joiner-1');
      await joiner.post('/api/list-invite/active-token-00001').expect(200);
    });

    it('answers 404 to a user who is not a member of the list', async () => {
      const team = seedTeamList();
      const inviteId = testApp.world.seedInvite({ listId: team.id, token: 'active-token-00001' });
      const agent = await testApp.signedInAs(STRANGER);

      const response = await agent.delete(`/api/list/${team.id}/invites/${inviteId}`).expect(404);

      expect(response.body).toEqual({ message: 'List not found' });
    });
  });
});
