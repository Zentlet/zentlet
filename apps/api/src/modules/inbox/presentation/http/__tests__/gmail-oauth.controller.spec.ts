import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APP_URL, buildInboxHttpTestApp, type InboxHttpTestApp } from './inbox-http-test-app';

const USER = 'user-1';
const CONNECT_PATH = '/api/inbox/gmail/connect';
const CALLBACK_PATH = '/api/inbox/gmail/callback';
const EXPIRED_STATE_COOKIE = 'gmail_oauth_state=; Path=/api/inbox/gmail; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT';

const TICKET_PATH = '/api/inbox/gmail/connect-ticket';
const EXPIRED_NATIVE_COOKIE = 'gmail_oauth_native=; Path=/api/inbox/gmail; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT';

const resultUrl = (result: string) => `${APP_URL}/admin?gmail=${result}`;
const nativeResultUrl = (result: string) => `zentlet://gmail?gmail=${result}`;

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
      expect(response.headers['set-cookie']).toEqual([
        `gmail_oauth_state=${state}; Path=/api/inbox/gmail; Max-Age=600; HttpOnly; SameSite=Lax`,
        EXPIRED_NATIVE_COOKIE,
      ]);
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
  describe('native app flow', () => {
    const COMPLETE_PATH = '/api/inbox/gmail/connect-complete';

    async function connectTicket(userId = USER): Promise<string> {
      const agent = await testApp.signedInAs(userId);
      const response = await agent.post(TICKET_PATH).expect(200);
      return response.body.ticket;
    }

    function appBrowser() {
      return request.agent(testApp.app.getHttpServer());
    }

    async function grantFromGoogle(ticket: string): Promise<string> {
      const browser = appBrowser();
      const connect = await browser.get(CONNECT_PATH).query({ ticket }).expect(307);
      const state = stateFromGoogleRedirect(connect.headers.location);
      const callback = await browser.get(CALLBACK_PATH).query({ state, code: 'auth-code' }).expect(307);
      const grant = new URL(callback.headers.location).searchParams.get('grant');
      if (!grant) {
        throw new Error(`No grant in ${callback.headers.location}`);
      }
      return grant;
    }

    afterEach(() => {
      vi.useRealTimers();
    });

    it('refuses a connect ticket without a signed-in user', async () => {
      await request(testApp.app.getHttpServer()).post(TICKET_PATH).expect(401);
    });

    it('hands the authorization back to the app without linking Gmail in the browser', async () => {
      const ticket = await connectTicket();
      const browser = appBrowser();
      const connect = await browser.get(CONNECT_PATH).query({ ticket }).expect(307);
      const state = stateFromGoogleRedirect(connect.headers.location);

      const callback = await browser.get(CALLBACK_PATH).query({ state, code: 'auth-code' }).expect(307);

      expect(callback.headers.location).toMatch(/^zentlet:\/\/gmail\?grant=[\w-]+\.[\w-]+$/);
      expect(callback.headers['set-cookie']).toEqual([EXPIRED_STATE_COOKIE, EXPIRED_NATIVE_COOKIE]);
      expect(testApp.gmailClient.exchangeCode).not.toHaveBeenCalled();
      expect(await testApp.gmailConnections.findByUser(USER)).toBeNull();
    });

    it('links Gmail when the signed-in app redeems its grant', async () => {
      const grant = await grantFromGoogle(await connectTicket());
      const app = await testApp.signedInAs(USER);

      const response = await app.post(COMPLETE_PATH).send({ grant }).expect(200);

      expect(response.body).toEqual({ result: 'connected' });
      expect(testApp.gmailClient.exchangeCode).toHaveBeenCalledWith('auth-code');
      expect(await testApp.gmailConnections.findByUser(USER)).toMatchObject({ email: 'cesar@gmail.com', status: 'active' });
    });

    it('does not link a Gmail to the ticket owner when someone else redeems the grant', async () => {
      const grant = await grantFromGoogle(await connectTicket('attacker'));
      const victim = await testApp.signedInAs(USER);

      const response = await victim.post(COMPLETE_PATH).send({ grant }).expect(200);

      expect(response.body).toEqual({ result: 'error' });
      expect(testApp.gmailClient.exchangeCode).not.toHaveBeenCalled();
      expect(await testApp.gmailConnections.findByUser('attacker')).toBeNull();
      expect(await testApp.gmailConnections.findByUser(USER)).toBeNull();
    });

    it('refuses to redeem a grant without a signed-in user', async () => {
      const grant = await grantFromGoogle(await connectTicket());

      await request(testApp.app.getHttpServer()).post(COMPLETE_PATH).send({ grant }).expect(401);

      expect(testApp.gmailClient.exchangeCode).not.toHaveBeenCalled();
    });

    it('does not accept a connect ticket as a grant', async () => {
      const ticket = await connectTicket();
      const app = await testApp.signedInAs(USER);

      const response = await app.post(COMPLETE_PATH).send({ grant: ticket }).expect(200);

      expect(response.body).toEqual({ result: 'error' });
      expect(testApp.gmailClient.exchangeCode).not.toHaveBeenCalled();
    });

    it('answers gmail=error when completing the connection throws', async () => {
      testApp.gmailClient.exchangeCode.mockRejectedValue(new Error('Google is down'));
      const grant = await grantFromGoogle(await connectTicket());
      const app = await testApp.signedInAs(USER);

      const response = await app.post(COMPLETE_PATH).send({ grant }).expect(200);

      expect(response.body).toEqual({ result: 'error' });
    });

    it('returns to the app with gmail=error for a forged ticket, without starting the authorization', async () => {
      const response = await appBrowser().get(CONNECT_PATH).query({ ticket: 'forged.ticket' }).expect(307);

      expect(response.headers.location).toBe(nativeResultUrl('error'));
      expect(response.headers['set-cookie']).toEqual([EXPIRED_STATE_COOKIE, EXPIRED_NATIVE_COOKIE]);
    });

    it('returns to the app with gmail=error for a ticket older than two minutes', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-08T10:00:00.000Z'));
      const ticket = await connectTicket();
      vi.setSystemTime(new Date('2026-12-08T10:02:01.000Z'));

      const response = await appBrowser().get(CONNECT_PATH).query({ ticket }).expect(307);

      expect(response.headers.location).toBe(nativeResultUrl('error'));
    });

    it('returns to the app with gmail=unavailable when Gmail is not configured', async () => {
      testApp.gmailClient.isAvailable.mockReturnValue(false);
      const ticket = await connectTicket();

      const response = await appBrowser().get(CONNECT_PATH).query({ ticket }).expect(307);

      expect(response.headers.location).toBe(nativeResultUrl('unavailable'));
    });

    it('returns to the app with gmail=cancelled when the user denied consent', async () => {
      const ticket = await connectTicket();
      const browser = appBrowser();
      const connect = await browser.get(CONNECT_PATH).query({ ticket }).expect(307);
      const state = stateFromGoogleRedirect(connect.headers.location);

      const response = await browser.get(CALLBACK_PATH).query({ state, error: 'access_denied' }).expect(307);

      expect(response.headers.location).toBe(nativeResultUrl('cancelled'));
    });

    it('does not accept the app cookie of one authorization for another one', async () => {
      const firstTicket = await connectTicket();
      const secondTicket = await connectTicket();
      const first = await appBrowser().get(CONNECT_PATH).query({ ticket: firstTicket }).expect(307);
      const second = await appBrowser().get(CONNECT_PATH).query({ ticket: secondTicket }).expect(307);
      const secondState = stateFromGoogleRedirect(second.headers.location);
      const setCookies = ([] as string[]).concat(first.headers['set-cookie'] ?? []);
      const firstNativeCookie = setCookies.find((cookie) => cookie.startsWith('gmail_oauth_native='))?.split(';')[0];

      const response = await request(testApp.app.getHttpServer())
        .get(CALLBACK_PATH)
        .query({ state: secondState, code: 'auth-code' })
        .set('Cookie', `gmail_oauth_state=${secondState}; ${firstNativeCookie}`)
        .expect(307);

      expect(response.headers.location).toBe(nativeResultUrl('error'));
    });

    it('does not accept a connect ticket in place of the app cookie', async () => {
      const ticket = await connectTicket();
      const browser = appBrowser();
      const connect = await browser.get(CONNECT_PATH).query({ ticket }).expect(307);
      const state = stateFromGoogleRedirect(connect.headers.location);

      const response = await request(testApp.app.getHttpServer())
        .get(CALLBACK_PATH)
        .query({ state, code: 'auth-code' })
        .set('Cookie', `gmail_oauth_state=${state}; gmail_oauth_native=${ticket}`)
        .expect(307);

      expect(response.headers.location).toBe(nativeResultUrl('error'));
    });

    it('clears a leftover app cookie when the web starts its own authorization', async () => {
      const attackerTicket = await connectTicket('attacker');
      const web = await testApp.signedInAs(USER);
      await web.get(CONNECT_PATH).query({ ticket: attackerTicket }).expect(307);

      const connect = await web.get(CONNECT_PATH).expect(307);
      const state = stateFromGoogleRedirect(connect.headers.location);
      const callback = await web.get(CALLBACK_PATH).query({ state, code: 'auth-code' }).expect(307);

      expect(callback.headers.location).toBe(resultUrl('connected'));
      expect(await testApp.gmailConnections.findByUser(USER)).toMatchObject({ status: 'active' });
      expect(await testApp.gmailConnections.findByUser('attacker')).toBeNull();
    });
  });
});
