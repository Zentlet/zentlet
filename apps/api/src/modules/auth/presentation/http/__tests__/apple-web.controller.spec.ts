import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import type { FakeAppleWebClient } from '../../../infrastructure/apple/fake-apple-web-client';
import { buildAuthTestApp } from '../../../testing/auth-test-app';

const APP_URL = 'https://app.example.com';
const COOKIE_NAME = '__Host-apple_tx';
const IDENTITY = {
  subject: 'apple-web-subject',
  email: 'web-customer@example.com',
  emailVerified: true,
};

describe('Sign in with Apple on the web', () => {
  let app: INestApplication;
  let appleWebClient: FakeAppleWebClient;

  beforeEach(async () => {
    ({ app, appleWebClient } = await buildAuthTestApp({
      emailConfigured: true,
    }));
    appleWebClient.grantCode('valid-code', IDENTITY);
  });

  afterEach(async () => {
    await app.close();
  });

  const startLogin = async (query = `legalConsent=${LEGAL_VERSION}`) => {
    const response = await request(app.getHttpServer())
      .get(`/auth/apple/login?${query}`)
      .expect(302);
    const setCookie = [response.headers['set-cookie']].flat().join(';');
    const browserSecret = setCookie.match(
      new RegExp(`${COOKIE_NAME}=([^;]+)`),
    )?.[1];
    const state = new URL(response.headers.location).searchParams.get('state');
    return { response, setCookie, browserSecret, state: state as string };
  };

  const callback = (
    body: Record<string, string>,
    browserSecret: string | undefined,
  ) => {
    const call = request(app.getHttpServer())
      .post('/auth/apple/callback')
      .type('form')
      .send(body);
    return browserSecret
      ? call.set('Cookie', `${COOKIE_NAME}=${browserSecret}`)
      : call;
  };

  it('redirects to Apple and binds the login to this browser with a cross-site cookie', async () => {
    const { response, setCookie } = await startLogin();

    expect(response.headers.location).toContain(
      'https://appleid.example/authorize',
    );
    expect(setCookie).toContain(`${COOKIE_NAME}=`);
    expect(setCookie).toContain('SameSite=None');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('HttpOnly');
  });

  it('refuses to start a login with a legal consent that is not the current one', async () => {
    await request(app.getHttpServer())
      .get('/auth/apple/login?legalConsent=1999-01-01')
      .expect(400);
  });

  it('signs in on the callback and redirects to the app with a session cookie', async () => {
    const { browserSecret, state } = await startLogin();

    const response = await callback(
      { code: 'valid-code', state },
      browserSecret,
    );

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(`${APP_URL}/`);
    expect([response.headers['set-cookie']].flat().join(';')).toContain('sid=');
  });

  it('keeps the relative path the login asked to return to', async () => {
    const { browserSecret, state } = await startLogin(
      `legalConsent=${LEGAL_VERSION}&redirectTo=/transactions`,
    );

    const response = await callback(
      { code: 'valid-code', state },
      browserSecret,
    );

    expect(response.headers.location).toBe(`${APP_URL}/transactions`);
  });

  it('ignores a redirect that points to another site', async () => {
    const { browserSecret, state } = await startLogin(
      `legalConsent=${LEGAL_VERSION}&redirectTo=//evil.example`,
    );

    const response = await callback(
      { code: 'valid-code', state },
      browserSecret,
    );

    expect(response.headers.location).toBe(`${APP_URL}/`);
  });

  it.each([
    ['a backslash', '/\\evil.example'],
    ['a non-ASCII path', '/ñandú'],
  ])('ignores a redirect with %s', async (_name, redirectTo) => {
    const { browserSecret, state } = await startLogin(
      `legalConsent=${LEGAL_VERSION}&redirectTo=${encodeURIComponent(redirectTo)}`,
    );

    const response = await callback(
      { code: 'valid-code', state },
      browserSecret,
    );

    expect(response.headers.location).toBe(`${APP_URL}/`);
  });

  it('refuses a callback from a browser that did not start the login', async () => {
    const { state } = await startLogin();

    const withoutCookie = await callback(
      { code: 'valid-code', state },
      undefined,
    );
    expect(withoutCookie.headers.location).toBe(
      `${APP_URL}/login?error=oauth_failed`,
    );
  });

  it('refuses a callback carrying another browser secret and spends the state', async () => {
    const { browserSecret, state } = await startLogin();

    const stolen = await callback(
      { code: 'valid-code', state },
      'someone-elses-secret',
    );
    expect(stolen.headers.location).toBe(`${APP_URL}/login?error=oauth_failed`);

    const original = await callback(
      { code: 'valid-code', state },
      browserSecret,
    );
    expect(original.headers.location).toBe(
      `${APP_URL}/login?error=oauth_failed`,
    );
  });

  it('accepts each state once', async () => {
    const { browserSecret, state } = await startLogin();
    await callback({ code: 'valid-code', state }, browserSecret).expect(302);

    const replay = await callback({ code: 'valid-code', state }, browserSecret);

    expect(replay.headers.location).toBe(`${APP_URL}/login?error=oauth_failed`);
  });

  it('refuses to create an account when the login started without the legal consent', async () => {
    const { browserSecret, state } = await startLogin('');

    const response = await callback(
      { code: 'valid-code', state },
      browserSecret,
    );

    expect(response.headers.location).toBe(
      `${APP_URL}/login?error=signup_disabled`,
    );
  });

  it('sends the customer back to the login when Apple reports an error', async () => {
    const { browserSecret, state } = await startLogin();

    const response = await callback(
      { error: 'user_cancelled_authorize', state },
      browserSecret,
    );

    expect(response.headers.location).toBe(
      `${APP_URL}/login?error=oauth_failed`,
    );
  });

  it('clears the browser cookie on every callback', async () => {
    const { browserSecret, state } = await startLogin();

    const response = await callback(
      { code: 'valid-code', state },
      browserSecret,
    );

    expect([response.headers['set-cookie']].flat().join(';')).toContain(
      `${COOKIE_NAME}=; Path=/; Secure; HttpOnly; SameSite=None; Max-Age=0`,
    );
  });
});
