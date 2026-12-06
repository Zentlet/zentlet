import type { INestApplication } from '@nestjs/common';
import { OidcService } from '@nestjs/authentication';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import { AccountRepository } from '../../../domain/account/account.repository';
import { UserRepository } from '../../../../users/domain/user.repository';
import { APP_URL, buildAuthTestApp, type FakeIdentity } from '../../../testing/auth-test-app';

describe('OidcController', () => {
  let app: INestApplication;
  let idp: { identity: FakeIdentity };
  let counter = 0;

  beforeAll(async () => {
    ({ app, idp } = await buildAuthTestApp({
      emailConfigured: false,
      oauth: true,
    }));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    counter += 1;
    idp.identity = {
      sub: `subject-${counter}`,
      email: `person-${counter}@example.com`,
      email_verified: true,
      name: 'Person',
      picture: 'https://example.com/p.png',
    };
  });

  const users = () => app.get(UserRepository);
  const accounts = () => app.get(AccountRepository);

  const login = (
    client: ReturnType<typeof request.agent>,
    provider: string,
    query: Record<string, string> = {},
  ) => client.get(`/auth/oidc/${provider}/login`).query(query);

  const signInThrough = async (
    provider: string,
    query: Record<string, string> = {},
  ) => {
    const client = request.agent(app.getHttpServer());
    const started = await login(client, provider, query).expect(302);
    const state = new URL(started.headers.location).searchParams.get('state');
    const finished = await client
      .get(`/auth/oidc/${provider}/callback`)
      .query({ code: 'code', state });
    return { client, finished };
  };

  const createUser = async (overrides: {
    email: string;
    emailVerified: boolean;
  }) => {
    const now = new Date();
    return users().create({
      id: crypto.randomUUID(),
      name: 'Existing',
      image: null,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    });
  };

  const errorOf = (location: string) =>
    new URL(location).searchParams.get('error');

  describe('starting a login', () => {
    it('redirects to the provider with PKCE and a state, and sets the transaction cookie', async () => {
      const response = await login(
        request.agent(app.getHttpServer()),
        'google',
      ).expect(302);

      const location = new URL(response.headers.location);
      expect(location.origin + location.pathname).toBe(
        'https://idp.example.com/authorize',
      );
      expect(location.searchParams.get('state')).toBeTruthy();
      expect(location.searchParams.get('code_challenge_method')).toBe('S256');
      expect(response.headers['set-cookie']?.[0]).toMatch(/^oidc_tx=/);
    });

    it('answers 404 for a provider that is not configured', async () => {
      await login(request.agent(app.getHttpServer()), 'github').expect(404);
    });

    it.each<Record<string, string>>([{}, { legalConsent: '2020-01-01' }])(
      'refuses to start a sign-up without the current legal consent (%j)',
      async (query) => {
        const response = await login(
          request.agent(app.getHttpServer()),
          'google-signup',
          query,
        ).expect(400);

        expect(response.body.code).toBe('LEGAL_CONSENT_REQUIRED');
        expect(response.headers['set-cookie']).toBeUndefined();
      },
    );

    it('starts a sign-up when the current legal consent is given', async () => {
      await login(request.agent(app.getHttpServer()), 'google-signup', {
        legalConsent: LEGAL_VERSION,
      }).expect(302);
    });
  });

  describe('signing up with the provider', () => {
    it('creates a verified account, opens a session and lands on the web app', async () => {
      const { client, finished } = await signInThrough('google-signup', {
        legalConsent: LEGAL_VERSION,
      });

      expect(finished.status).toBe(302);
      expect(finished.headers.location).toBe(APP_URL);
      const me = await client.get('/me').expect(200);
      expect(me.body.user).toMatchObject({
        email: idp.identity.email,
        name: 'Person',
        emailVerified: true,
        image: 'https://example.com/p.png',
      });
    });

    it('signs the same person in later through the plain sign-in, even if the provider email changed', async () => {
      await signInThrough('google-signup', { legalConsent: LEGAL_VERSION });
      idp.identity = { ...idp.identity, email: 'changed@example.com' };

      const { client, finished } = await signInThrough('google');

      expect(finished.headers.location).toBe(APP_URL);
      await client.get('/me').expect(200);
    });

    it('lands on a relative redirectTo and ignores an absolute one', async () => {
      const relative = await signInThrough('google-signup', {
        legalConsent: LEGAL_VERSION,
        redirectTo: '/app/settings',
      });
      expect(relative.finished.headers.location).toBe(
        `${APP_URL}/app/settings`,
      );

      counter += 1;
      idp.identity = {
        ...idp.identity,
        sub: 'other',
        email: 'other@example.com',
      };
      const absolute = await signInThrough('google-signup', {
        legalConsent: LEGAL_VERSION,
        redirectTo: 'https://evil.example.com',
      });
      expect(absolute.finished.headers.location).toBe(APP_URL);
    });
  });

  describe('signing in without an account', () => {
    it('does not create one: sends the browser back with signup_disabled and no session', async () => {
      const { client, finished } = await signInThrough('google');

      expect(errorOf(finished.headers.location)).toBe('signup_disabled');
      expect(finished.headers.location).toMatch(
        new RegExp(`^${APP_URL}/login`),
      );
      expect(
        (
          finished.headers['set-cookie'] as unknown as string[] | undefined
        )?.some((cookie) => cookie.startsWith('sid=')),
      ).toBeFalsy();
      await client.get('/me').expect(401);
      await expect(
        users().findByEmail(idp.identity.email as string),
      ).resolves.toBeNull();
    });
  });

  describe('an existing account with the same email', () => {
    it('is linked and signed in when its email is verified', async () => {
      const user = await createUser({
        email: idp.identity.email as string,
        emailVerified: true,
      });

      const { client, finished } = await signInThrough('google');

      expect(finished.headers.location).toBe(APP_URL);
      const me = await client.get('/me').expect(200);
      expect(me.body.user.id).toBe(user.id);
      await expect(
        accounts().findByProvider('google', idp.identity.sub),
      ).resolves.toMatchObject({ userId: user.id });
    });

    it('is NOT linked when its email is unverified (pre-registered by someone else), and nothing is linked', async () => {
      await createUser({
        email: idp.identity.email as string,
        emailVerified: false,
      });

      const { client, finished } = await signInThrough('google-signup', {
        legalConsent: LEGAL_VERSION,
      });

      expect(errorOf(finished.headers.location)).toBe('account_not_linked');
      await client.get('/me').expect(401);
      await expect(
        accounts().findByProvider('google', idp.identity.sub),
      ).resolves.toBeNull();
    });
  });

  describe('a provider that did not verify the email', () => {
    it('is refused with email_not_verified, even for an existing account', async () => {
      await createUser({
        email: idp.identity.email as string,
        emailVerified: true,
      });
      idp.identity = { ...idp.identity, email_verified: false };

      const { client, finished } = await signInThrough('google');

      expect(errorOf(finished.headers.location)).toBe('email_not_verified');
      await client.get('/me').expect(401);
    });
  });

  describe('a callback that was not started in this browser', () => {
    it('sends the browser back with oauth_failed and no session', async () => {
      const starter = request.agent(app.getHttpServer());
      const started = await login(starter, 'google-signup', {
        legalConsent: LEGAL_VERSION,
      }).expect(302);
      const state = new URL(started.headers.location).searchParams.get('state');
      const stranger = request.agent(app.getHttpServer());

      const finished = await stranger
        .get('/auth/oidc/google-signup/callback')
        .query({ code: 'code', state });

      expect(errorOf(finished.headers.location)).toBe('oauth_failed');
      await stranger.get('/me').expect(401);
    });

    it('sends the browser back with oauth_failed when the provider reports an error', async () => {
      const client = request.agent(app.getHttpServer());
      const started = await login(client, 'google').expect(302);
      const state = new URL(started.headers.location).searchParams.get('state');

      const finished = await client
        .get('/auth/oidc/google/callback')
        .query({ error: 'access_denied', state });

      expect(errorOf(finished.headers.location)).toBe('oauth_failed');
    });
  });

  describe('an unexpected failure during the callback', () => {
    it('still redirects with a generic error, instead of a raw 500', async () => {
      const client = request.agent(app.getHttpServer());
      const started = await login(client, 'google').expect(302);
      const state = new URL(started.headers.location).searchParams.get(
        'state',
      );
      vi.spyOn(app.get(OidcService), 'finish').mockRejectedValueOnce(
        new Error('provider unreachable'),
      );

      const finished = await client
        .get('/auth/oidc/google/callback')
        .query({ code: 'code', state });

      expect(finished.status).toBe(302);
      expect(errorOf(finished.headers.location)).toBe('oauth_failed');
    });
  });

  describe('connecting a provider to a signed-in account', () => {
    it('is not supported: the link flag is ignored, so it starts a normal sign-in', async () => {
      const client = request.agent(app.getHttpServer());

      const response = await login(client, 'google', { link: 'true' }).expect(
        302,
      );

      expect(
        new URL(response.headers.location).searchParams.get('state'),
      ).toBeTruthy();
    });
  });
});
