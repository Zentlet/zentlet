import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { APP_URL, buildInboxHttpTestApp, type InboxHttpTestApp } from './inbox-http-test-app';

const USER = 'user-1';
const CONNECT_PATH = '/api/inbox/gmail/connect';
const CALLBACK_PATH = '/api/inbox/gmail/callback';
const EXPIRED_STATE_COOKIE = 'gmail_oauth_state=; Path=/api/inbox/gmail; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT';

const resultUrl = (result: string) => `${APP_URL}/admin?gmail=${result}`;

function stateFromGoogleRedirect(location: string): string {
  const state = new URL(location).searchParams.get('state');
  if (!state) {
    throw new Error(`No state in ${location}`);
  }
  return state;
}

describe('GmailOAuthController', () => {
  let testApp: InboxHttpTestApp;

  beforeEach(async () => {
    testApp = await buildInboxHttpTestApp();
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('GET /api/inbox/gmail/connect', () => {
    it('redirects to the app with gmail=error and no state cookie when there is no session', async () => {
      const response = await request(testApp.app.getHttpServer()).get(CONNECT_PATH).expect(307);

      expect(response.headers.location).toBe(resultUrl('error'));
      expect(response.headers['set-cookie']).toEqual([EXPIRED_STATE_COOKIE]);
    });

    it('redirects to the app with gmail=unavailable when Gmail is not configured', async () => {
      testApp.gmailClient.isAvailable.mockReturnValue(false);
      const agent = await testApp.signedInAs(USER);

      const response = await agent.get(CONNECT_PATH).expect(307);

      expect(response.headers.location).toBe(resultUrl('unavailable'));
    });

    it('redirects to Google and remembers the state in an httpOnly cookie scoped to the Gmail routes', async () => {
      const agent = await testApp.signedInAs(USER);

      const response = await agent.get(CONNECT_PATH).expect(307);

      const state = stateFromGoogleRedirect(response.headers.location);
      expect(response.headers.location).toBe(`https://accounts.google.com?state=${state}`);
      expect(response.headers['set-cookie']).toEqual([`gmail_oauth_state=${state}; Path=/api/inbox/gmail; Max-Age=600; HttpOnly; SameSite=Lax`]);
    });
  });

  describe('GET /api/inbox/gmail/callback', () => {
    async function startConnect() {
      const agent = await testApp.signedInAs(USER);
      const response = await agent.get(CONNECT_PATH).expect(307);
      return { agent, state: stateFromGoogleRedirect(response.headers.location) };
    }

    it('connects Gmail when the state matches this browser and redirects with gmail=connected', async () => {
      const { agent, state } = await startConnect();

      const response = await agent.get(CALLBACK_PATH).query({ state, code: 'auth-code' }).expect(307);

      expect(response.headers.location).toBe(resultUrl('connected'));
      expect(response.headers['set-cookie']).toEqual([EXPIRED_STATE_COOKIE]);
      expect(testApp.gmailClient.exchangeCode).toHaveBeenCalledWith('auth-code');
      expect(await testApp.gmailConnections.findByUser(USER)).toMatchObject({ email: 'cesar@gmail.com', status: 'active' });
    });

    it('redirects with the use case result, e.g. gmail=taken when the account belongs to someone else', async () => {
      testApp.gmailConnections.seed({
        id: 'connection-1',
        userId: 'user-2',
        email: 'cesar@gmail.com',
        sealedRefreshToken: 'sealed:refresh-1',
        status: 'active',
        historyId: null,
        watchExpiresAt: null,
        lastSyncedAt: null,
      });
      const { agent, state } = await startConnect();

      const response = await agent.get(CALLBACK_PATH).query({ state, code: 'auth-code' }).expect(307);

      expect(response.headers.location).toBe(resultUrl('taken'));
    });

    it('rejects a state that does not match the cookie without exchanging the code', async () => {
      const { agent } = await startConnect();

      const response = await agent.get(CALLBACK_PATH).query({ state: 'forged-state', code: 'auth-code' }).expect(307);

      expect(response.headers.location).toBe(resultUrl('error'));
      expect(testApp.gmailClient.exchangeCode).not.toHaveBeenCalled();
    });

    it('rejects a callback without the state cookie without exchanging the code', async () => {
      const agent = await testApp.signedInAs(USER);

      const response = await agent.get(CALLBACK_PATH).query({ state: 'any-state', code: 'auth-code' }).expect(307);

      expect(response.headers.location).toBe(resultUrl('error'));
      expect(testApp.gmailClient.exchangeCode).not.toHaveBeenCalled();
    });

    it('rejects a callback without a state parameter even when a cookie is present', async () => {
      const { agent } = await startConnect();

      const response = await agent.get(CALLBACK_PATH).query({ code: 'auth-code' }).expect(307);

      expect(response.headers.location).toBe(resultUrl('error'));
      expect(testApp.gmailClient.exchangeCode).not.toHaveBeenCalled();
    });

    it('redirects with gmail=cancelled when the user denied consent', async () => {
      const { agent, state } = await startConnect();

      const response = await agent.get(CALLBACK_PATH).query({ state, error: 'access_denied' }).expect(307);

      expect(response.headers.location).toBe(resultUrl('cancelled'));
      expect(testApp.gmailClient.exchangeCode).not.toHaveBeenCalled();
    });

    it('redirects with gmail=error when Google returns neither a code nor a consent denial', async () => {
      const { agent, state } = await startConnect();

      const response = await agent.get(CALLBACK_PATH).query({ state, error: 'server_error' }).expect(307);

      expect(response.headers.location).toBe(resultUrl('error'));
    });

    it('redirects with gmail=error when the state matches but there is no session, without exchanging the code', async () => {
      const response = await request(testApp.app.getHttpServer())
        .get(CALLBACK_PATH)
        .query({ state: 'browser-state', code: 'auth-code' })
        .set('Cookie', 'gmail_oauth_state=browser-state')
        .expect(307);

      expect(response.headers.location).toBe(resultUrl('error'));
      expect(testApp.gmailClient.exchangeCode).not.toHaveBeenCalled();
    });

    it('redirects with gmail=error when completing the connection throws', async () => {
      testApp.gmailClient.exchangeCode.mockRejectedValue(new Error('Google is down'));
      const { agent, state } = await startConnect();

      const response = await agent.get(CALLBACK_PATH).query({ state, code: 'auth-code' }).expect(307);

      expect(response.headers.location).toBe(resultUrl('error'));
      expect(await testApp.gmailConnections.findByUser(USER)).toBeNull();
    });
  });
});
