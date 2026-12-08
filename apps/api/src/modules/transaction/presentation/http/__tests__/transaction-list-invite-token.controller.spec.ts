import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildTransactionHttpTestApp, type TransactionHttpTestApp } from '../../../testing/transaction-http-test-app';

const OWNER = 'owner-1';
const EDITOR = 'editor-1';
const JOINER = 'joiner-1';
const TOKEN = 'invite-token-123456';
const EXPIRED = new Date('2020-01-01T00:00:00.000Z');

function clearsPendingInviteCookie(setCookieHeader: string[] | string | undefined): boolean {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader ?? ''];
  return cookies.some((cookie) => cookie.startsWith('list_invite=;') && cookie.includes('Expires=Thu, 01 Jan 1970'));
}

describe('TransactionListInviteTokenController', () => {
  let testApp: TransactionHttpTestApp;

  beforeEach(async () => {
    testApp = await buildTransactionHttpTestApp();
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  const anonymous = () => request(testApp.app.getHttpServer());
  const seedTeamList = (currency = 'PEN') =>
    testApp.world.seedSharedList({ ownerId: OWNER, name: 'Team', currency, members: [[EDITOR, 'editor']] });

  describe('GET /api/list-invite/:token', () => {
    it('rejects a request without a session with 401, like apps/web', async () => {
      await anonymous().get(`/api/list-invite/${TOKEN}`).expect(401);
    });

    it('answers 200 with the preview and clears the pending-invite cookie', async () => {
      const team = seedTeamList();
      testApp.world.seedProfile(OWNER, 'Olivia');
      testApp.world.seedInvite({ listId: team.id, token: TOKEN, role: 'viewer' });
      const agent = await testApp.signedInAs(JOINER);

      const response = await agent.get(`/api/list-invite/${TOKEN}`).expect(200);

      expect(response.body).toEqual({
        listId: team.id,
        name: 'Team',
        icon: '👥',
        color: '#D6E8F7',
        currency: 'PEN',
        ownerName: 'Olivia',
        memberCount: 2,
        role: 'viewer',
        isMember: false,
      });
      expect(clearsPendingInviteCookie(response.headers['set-cookie'])).toBe(true);
    });

    it('still previews an expired invite for someone who is already a member', async () => {
      const team = seedTeamList();
      testApp.world.seedInvite({ listId: team.id, token: TOKEN, expiresAt: EXPIRED });
      const agent = await testApp.signedInAs(EDITOR);

      const response = await agent.get(`/api/list-invite/${TOKEN}`).expect(200);

      expect(response.body).toMatchObject({ listId: team.id, isMember: true });
    });

    it('answers 410 for an expired invite to a non-member and still clears the cookie', async () => {
      const team = seedTeamList();
      testApp.world.seedInvite({ listId: team.id, token: TOKEN, expiresAt: EXPIRED });
      const agent = await testApp.signedInAs(JOINER);

      const response = await agent.get(`/api/list-invite/${TOKEN}`).expect(410);

      expect(response.body).toEqual({ message: 'Invite is invalid or expired' });
      expect(clearsPendingInviteCookie(response.headers['set-cookie'])).toBe(true);
    });

    it('answers 410 for a token that is malformed or unknown', async () => {
      const agent = await testApp.signedInAs(JOINER);

      const malformed = await agent.get('/api/list-invite/short').expect(410);
      const unknown = await agent.get(`/api/list-invite/${TOKEN}`).expect(410);

      expect(malformed.body).toEqual({ message: 'Invite is invalid or expired' });
      expect(unknown.body).toEqual({ message: 'Invite is invalid or expired' });
    });
  });

  describe('POST /api/list-invite/:token', () => {
    it('rejects a request without a session with 401', async () => {
      await anonymous().post(`/api/list-invite/${TOKEN}`).expect(401);
    });

    it('answers 200 { listId, joined: true } and adds the caller with the invite role', async () => {
      const team = seedTeamList();
      testApp.world.seedInvite({ listId: team.id, token: TOKEN, role: 'editor' });
      const agent = await testApp.signedInAs(JOINER);

      const response = await agent.post(`/api/list-invite/${TOKEN}`).expect(200);

      expect(response.body).toEqual({ listId: team.id, joined: true });
      expect((await testApp.world.members.find(team.id, JOINER))?.role).toBe('editor');
    });

    it('tells the list owner that the caller joined, with the list and member names', async () => {
      const team = seedTeamList();
      testApp.world.seedProfile(JOINER, 'Julia');
      testApp.world.seedInvite({ listId: team.id, token: TOKEN, role: 'viewer' });
      const agent = await testApp.signedInAs(JOINER);

      await agent.post(`/api/list-invite/${TOKEN}`).expect(200);

      expect(testApp.world.listNotifier.memberJoinedNotices).toEqual([
        { ownerId: OWNER, notice: { listId: team.id, listName: 'Team', memberName: 'Julia' } },
      ]);
    });

    it('tells the owner nothing when the caller was already a member or the invite is refused', async () => {
      const team = seedTeamList('USD');
      testApp.world.seedInvite({ listId: team.id, token: TOKEN, role: 'editor' });

      await (await testApp.signedInAs(EDITOR)).post(`/api/list-invite/${TOKEN}`).expect(200);
      await (await testApp.signedInAs(JOINER)).post(`/api/list-invite/${TOKEN}`).expect(409);
      await (await testApp.signedInAs(JOINER)).post('/api/list-invite/unknown-token-00001').expect(410);

      expect(testApp.world.listNotifier.memberJoinedNotices).toEqual([]);
    });

    it('answers 200 { joined: false } for someone who is already a member', async () => {
      const team = seedTeamList();
      testApp.world.seedInvite({ listId: team.id, token: TOKEN });
      const agent = await testApp.signedInAs(EDITOR);

      await agent.post(`/api/list-invite/${TOKEN}`).expect(200, { listId: team.id, joined: false });
    });

    it('answers 410 for a used, expired, malformed or unknown invite', async () => {
      const team = seedTeamList();
      testApp.world.seedInvite({ listId: team.id, token: 'used-token-0000001', acceptedAt: new Date('2026-01-02') });
      testApp.world.seedInvite({ listId: team.id, token: 'expired-token-00001', expiresAt: EXPIRED });
      const agent = await testApp.signedInAs(JOINER);

      for (const token of ['used-token-0000001', 'expired-token-00001', 'short', TOKEN]) {
        const response = await agent.post(`/api/list-invite/${token}`).expect(410);
        expect(response.body).toEqual({ message: 'Invite is invalid or expired' });
      }
      expect(await testApp.world.members.find(team.id, JOINER)).toBeNull();
    });

    it("answers 409 for an editor invite when the list currency differs from the caller's account currency", async () => {
      const team = seedTeamList('USD');
      testApp.world.seedInvite({ listId: team.id, token: TOKEN, role: 'editor' });
      const agent = await testApp.signedInAs(JOINER);

      const response = await agent.post(`/api/list-invite/${TOKEN}`).expect(409);

      expect(response.body).toEqual({ message: 'List currency differs from your account currency' });
      expect(await testApp.world.members.find(team.id, JOINER)).toBeNull();
    });
  });
});
