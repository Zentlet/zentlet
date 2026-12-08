import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UserRepository } from '../../../../user/domain/user.repository';
import { SignUpWithCredentialUseCase } from '../../../application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import type { FakeAppleIdentityVerifier } from '../../../infrastructure/credentials/fake-apple-identity-verifier';
import {
  buildAuthTestApp,
  type FakeCaptchaVerifier,
} from '../../../testing/auth-test-app';
import { totpCode } from '../../../testing/totp';
import { LEGAL_CONSENT_HEADER } from '../../auth.constants';

const EMAIL = 'native-customer@example.com';
const PASSWORD = 'correct-password';
const NONCE = 'raw-nonce-value';

type TokenBody = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: { id: string; email: string };
};

describe('token sign-in for the mobile app', () => {
  let app: INestApplication;
  let captcha: FakeCaptchaVerifier;
  let appleIdentities: FakeAppleIdentityVerifier;
  let rateLimiter: { enforcing: boolean; keys: string[] };

  const setUp = async (emailConfigured: boolean) => {
    ({ app, captcha, appleIdentities, rateLimiter } = await buildAuthTestApp({
      emailConfigured,
    }));
  };

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  const verifiedCustomer = async () => {
    const { user } = await app.get(SignUpWithCredentialUseCase).execute({
      email: EMAIL,
      password: PASSWORD,
      name: 'Customer',
      acceptedLegalVersion: LEGAL_VERSION,
    });
    await app.get(UserRepository).markEmailVerified(user.id, EMAIL);
    return user;
  };

  const signIn = async (): Promise<TokenBody> =>
    (
      await http()
        .post('/auth/token')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(200)
    ).body;

  const refresh = (refreshToken: string) =>
    http().post('/auth/token/refresh').send({ refreshToken });

  describe('with email verification on', () => {
    beforeEach(async () => {
      await setUp(true);
    });

    it('returns an access token, a refresh token and the user, and sets no cookie', async () => {
      const user = await verifiedCustomer();

      const response = await http()
        .post('/auth/token')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(200);

      expect(response.body).toEqual({
        accessToken: expect.any(String),
        refreshToken: expect.any(String),
        expiresIn: 900,
        user: expect.objectContaining({ id: user.id, email: EMAIL }),
      });
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('does not ask the mobile app for a captcha', async () => {
      await verifiedCustomer();
      captcha.isEnabled = true;

      await http()
        .post('/auth/token')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(200);
    });

    it('shares the sign-in rate limit of the cookie route, per address and per email', async () => {
      await verifiedCustomer();

      await signIn();

      expect(rateLimiter.keys).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^auth:sign-in:ip:/),
          expect.stringMatching(/sign-in.*native-customer@example\.com/),
        ]),
      );
    });

    it('answers 401 INVALID_CREDENTIALS for a wrong password', async () => {
      await verifiedCustomer();

      const response = await http()
        .post('/auth/token')
        .send({ email: EMAIL, password: 'wrong-password' })
        .expect(401);

      expect(response.body.code).toBe('INVALID_CREDENTIALS');
    });

    it('answers 403 EMAIL_NOT_VERIFIED until the email is verified', async () => {
      await app.get(SignUpWithCredentialUseCase).execute({
        email: EMAIL,
        password: PASSWORD,
        name: 'Customer',
        acceptedLegalVersion: LEGAL_VERSION,
      });

      const response = await http()
        .post('/auth/token')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(403);

      expect(response.body.code).toBe('EMAIL_NOT_VERIFIED');
    });

    it('signs the bearer into GET /me, with the access token expiry as the session expiry', async () => {
      const user = await verifiedCustomer();
      const { accessToken } = await signIn();

      const response = await http()
        .get('/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.user.id).toBe(user.id);
      expect(response.body.hasPassword).toBe(true);
      const expiresAt = new Date(response.body.session.expiresAt).getTime();
      expect(expiresAt).toBeGreaterThan(Date.now());
      expect(expiresAt).toBeLessThanOrEqual(Date.now() + 900_000);
    });

    it('refuses GET /me with a forged bearer token', async () => {
      await http()
        .get('/me')
        .set('Authorization', 'Bearer not-a-jwt')
        .expect(401);
    });

    it('rotates the refresh token, and the new access token works', async () => {
      await verifiedCustomer();
      const first = await signIn();

      const rotated = (await refresh(first.refreshToken).expect(200)).body;

      expect(rotated.refreshToken).not.toBe(first.refreshToken);
      await http()
        .get('/me')
        .set('Authorization', `Bearer ${rotated.accessToken}`)
        .expect(200);
    });

    it('revokes the whole family when a spent refresh token comes back', async () => {
      await verifiedCustomer();
      const first = await signIn();
      const rotated = (await refresh(first.refreshToken).expect(200)).body;

      await refresh(first.refreshToken).expect(401);

      await refresh(rotated.refreshToken).expect(401);
    });

    it('signs the device out when its refresh token is revoked', async () => {
      await verifiedCustomer();
      const { refreshToken } = await signIn();

      await http()
        .post('/auth/token/revoke')
        .send({ refreshToken })
        .expect(204);

      await refresh(refreshToken).expect(401);
    });

    it('answers 204 when revoking an unknown token, so tokens cannot be probed', async () => {
      await http()
        .post('/auth/token/revoke')
        .send({ refreshToken: 'unknown-token' })
        .expect(204);
    });

    it('asks for the second factor, then signs in with the code', async () => {
      await verifiedCustomer();
      const client = request.agent(app.getHttpServer());
      await client
        .post('/auth/sign-in')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(200);
      const { secret } = (await client.post('/auth/mfa/enroll').expect(201))
        .body;
      await client
        .post('/auth/mfa/confirm')
        .send({ code: totpCode(secret, -1) })
        .expect(200);

      const challenged = await http()
        .post('/auth/token')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(401);
      expect(challenged.body.errorCode).toBe('mfa_required');

      const response = await http()
        .post('/auth/token')
        .send({
          email: EMAIL,
          password: PASSWORD,
          secondFactor: { code: totpCode(secret) },
        })
        .expect(200);
      expect(response.body.accessToken).toEqual(expect.any(String));
    });

    it('signs the mobile app out when two-factor is turned off from another session', async () => {
      await verifiedCustomer();
      const browser = request.agent(app.getHttpServer());
      await browser
        .post('/auth/sign-in')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(200);
      const { secret } = (await browser.post('/auth/mfa/enroll').expect(201))
        .body;
      await browser
        .post('/auth/mfa/confirm')
        .send({ code: totpCode(secret, -1) })
        .expect(200);
      const { refreshToken } = (
        await http()
          .post('/auth/token')
          .send({
            email: EMAIL,
            password: PASSWORD,
            secondFactor: { code: totpCode(secret) },
          })
          .expect(200)
      ).body;

      await browser
        .post('/auth/mfa/disable')
        .send({ code: totpCode(secret, 1) })
        .expect(204);

      await refresh(refreshToken).expect(401);
    });

    it('refuses token sign-up without the legal consent', async () => {
      const response = await http()
        .post('/auth/token/sign-up')
        .send({ name: 'Customer', email: EMAIL, password: PASSWORD })
        .expect(400);

      expect(response.body.code).toBe('LEGAL_CONSENT_REQUIRED');
    });

    it('asks for email verification after token sign-up, without a captcha', async () => {
      captcha.isEnabled = true;

      const response = await http()
        .post('/auth/token/sign-up')
        .set(LEGAL_CONSENT_HEADER, LEGAL_VERSION)
        .send({ name: 'Customer', email: EMAIL, password: PASSWORD })
        .expect(201);

      expect(response.body).toEqual({ emailVerificationRequired: true });
    });

    it('deletes the account with a bearer token and revokes its refresh tokens', async () => {
      await verifiedCustomer();
      const { accessToken, refreshToken } = await signIn();

      await http()
        .delete('/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ password: PASSWORD })
        .expect(204);

      await refresh(refreshToken).expect(401);
      await http()
        .get('/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(401);
    });

    it('signs in with Apple and returns tokens', async () => {
      const identityToken = appleIdentities.issueToken(
        { subject: 'apple-subject-1', email: EMAIL, emailVerified: true },
        NONCE,
      );

      const response = await http()
        .post('/auth/apple/token')
        .set(LEGAL_CONSENT_HEADER, LEGAL_VERSION)
        .send({ identityToken, nonce: NONCE })
        .expect(200);

      expect(response.body).toEqual({
        accessToken: expect.any(String),
        refreshToken: expect.any(String),
        expiresIn: 900,
        user: expect.objectContaining({ email: EMAIL }),
      });
      expect(response.headers['set-cookie']).toBeUndefined();
    });
  });

  describe('with email verification off', () => {
    beforeEach(async () => {
      await setUp(false);
    });

    it('signs the new account in with tokens right after token sign-up', async () => {
      const response = await http()
        .post('/auth/token/sign-up')
        .set(LEGAL_CONSENT_HEADER, LEGAL_VERSION)
        .send({ name: 'Customer', email: EMAIL, password: PASSWORD })
        .expect(201);

      expect(response.body).toEqual({
        accessToken: expect.any(String),
        refreshToken: expect.any(String),
        expiresIn: 900,
        user: expect.objectContaining({ email: EMAIL }),
      });
    });
  });
});
