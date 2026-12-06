import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SignUpWithCredentialUseCase } from '../../../application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import { LEGAL_CONSENT_HEADER } from '../../auth.constants';
import { buildAuthTestApp } from '../../../testing/auth-test-app';

const EMAIL = 'customer@example.com';
const PASSWORD = 'correct-password';

describe('AuthController', () => {
  let app: INestApplication;

  beforeAll(async () => {
    ({ app } = await buildAuthTestApp({ emailConfigured: false }));
    await app.get(SignUpWithCredentialUseCase).execute({
      email: EMAIL,
      password: PASSWORD,
      name: 'Customer',
      acceptedLegalVersion: LEGAL_VERSION,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const signIn = (
    client: ReturnType<typeof request.agent>,
    password = PASSWORD,
  ) => client.post('/auth/sign-in').send({ email: EMAIL, password });

  it('signs in with the right password and opens a cookie session', async () => {
    const client = request.agent(app.getHttpServer());

    const response = await signIn(client).expect(200);

    expect(response.body.user.email).toBe(EMAIL);
    expect(response.headers['set-cookie']?.[0]).toMatch(/^sid=.*HttpOnly/);
  });

  it('serves the signed-in user at GET /me', async () => {
    const client = request.agent(app.getHttpServer());
    await signIn(client).expect(200);

    const response = await client.get('/me').expect(200);

    expect(response.body.user.email).toBe(EMAIL);
  });

  it('rejects a wrong password with 401 and sets no cookie', async () => {
    const client = request.agent(app.getHttpServer());

    const response = await signIn(client, 'wrong-password').expect(401);

    expect(response.body.code).toBe('INVALID_CREDENTIALS');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('rejects GET /me without a session with 401', async () => {
    await request(app.getHttpServer()).get('/me').expect(401);
  });

  it('rejects an invalid body with 400', async () => {
    await request(app.getHttpServer())
      .post('/auth/sign-in')
      .send({ email: 'not-an-email', password: 'x' })
      .expect(400);
  });

  it('signs out: the session cookie stops working', async () => {
    const client = request.agent(app.getHttpServer());
    await signIn(client).expect(200);

    await client.post('/auth/sign-out').expect(204);

    await client.get('/me').expect(401);
  });

  describe('sign-up', () => {
    const body = {
      name: 'New Customer',
      email: 'new@example.com',
      password: 'long-enough-password',
    };
    const withConsent = (
      client: ReturnType<typeof request.agent>,
      payload: object,
    ) =>
      client
        .post('/auth/sign-up')
        .set(LEGAL_CONSENT_HEADER, LEGAL_VERSION)
        .send(payload);

    it('creates the account, opens a cookie session and serves GET /me', async () => {
      const client = request.agent(app.getHttpServer());

      const response = await withConsent(client, body).expect(201);

      expect(response.body.user.email).toBe(body.email);
      expect(response.headers['set-cookie']?.[0]).toMatch(/^sid=.*HttpOnly/);
      await client.get('/me').expect(200);
    });

    it('can sign in afterwards with the chosen password', async () => {
      const client = request.agent(app.getHttpServer());
      await withConsent(client, { ...body, email: 'again@example.com' }).expect(
        201,
      );

      await request(app.getHttpServer())
        .post('/auth/sign-in')
        .send({ email: 'again@example.com', password: body.password })
        .expect(200);
    });

    it.each([undefined, '2020-01-01'])(
      'rejects with LEGAL_CONSENT_REQUIRED when the consent header is %j',
      async (header) => {
        const call = request(app.getHttpServer()).post('/auth/sign-up');
        const response = await (
          header ? call.set(LEGAL_CONSENT_HEADER, header) : call
        )
          .send({ ...body, email: 'no-consent@example.com' })
          .expect(400);

        expect(response.body.code).toBe('LEGAL_CONSENT_REQUIRED');
        expect(response.headers['set-cookie']).toBeUndefined();
      },
    );

    it('responds like a pending sign-up for an email that already has an account, so the reply cannot be used to enumerate accounts', async () => {
      const response = await withConsent(request.agent(app.getHttpServer()), {
        ...body,
        email: EMAIL,
      }).expect(201);

      expect(response.body).toEqual({ emailVerificationRequired: true });
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it.each([
      ['a short password', { ...body, password: 'short' }],
      ['an invalid email', { ...body, email: 'nope' }],
      ['an empty name', { ...body, name: '  ' }],
    ])('rejects %s with 400', async (_label, payload) => {
      await withConsent(request.agent(app.getHttpServer()), payload).expect(
        400,
      );
    });
  });
});
