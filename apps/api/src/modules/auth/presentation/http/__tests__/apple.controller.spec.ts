import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UserRepository } from '../../../../users/domain/user.repository';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import type { InMemoryLegalConsentRepository } from '../../../infrastructure/consent/in-memory-legal-consent.repository';
import type { FakeAppleIdentityVerifier } from '../../../infrastructure/credentials/fake-apple-identity-verifier';
import { SignUpWithCredentialUseCase } from '../../../application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import { LEGAL_CONSENT_HEADER } from '../../auth.constants';
import { buildAuthTestApp } from '../../../testing/auth-test-app';

const EMAIL = 'apple-customer@example.com';
const NONCE = 'raw-nonce-value';

describe('Sign in with Apple', () => {
  let app: INestApplication;
  let appleIdentities: FakeAppleIdentityVerifier;
  let legalConsents: InMemoryLegalConsentRepository;

  beforeEach(async () => {
    ({ app, appleIdentities, legalConsents } = await buildAuthTestApp({
      emailConfigured: true,
    }));
  });

  afterEach(async () => {
    await app.close();
  });

  const identityToken = (
    overrides: { email?: string; emailVerified?: boolean } = {},
  ) =>
    appleIdentities.issueToken(
      {
        subject: 'apple-subject-1',
        email: overrides.email ?? EMAIL,
        emailVerified: overrides.emailVerified ?? true,
      },
      NONCE,
    );

  const signIn = (
    token: string,
    { consent }: { consent?: string } = {},
    nonce = NONCE,
  ) => {
    const call = request
      .agent(app.getHttpServer())
      .post('/auth/apple')
      .send({ identityToken: token, nonce });
    return consent ? call.set(LEGAL_CONSENT_HEADER, consent) : call;
  };

  const existingCustomer = async () => {
    const { user } = await app.get(SignUpWithCredentialUseCase).execute({
      email: EMAIL,
      password: 'correct-password',
      name: 'Customer',
      acceptedLegalVersion: LEGAL_VERSION,
    });
    await app.get(UserRepository).markEmailVerified(user.id, EMAIL);
    return user;
  };

  it('creates the account and signs in when the legal consent travels with the request', async () => {
    const response = await signIn(identityToken(), {
      consent: LEGAL_VERSION,
    }).expect(200);

    expect(response.body.user.email).toBe(EMAIL);
    expect(response.body.mfaRequired).toBe(false);
    expect(legalConsents.rows).toContainEqual({
      userId: response.body.user.id,
      document: 'terms',
      version: LEGAL_VERSION,
    });
  });

  it('keeps the session cookie so the next request is signed in', async () => {
    const client = request.agent(app.getHttpServer());
    await client
      .post('/auth/apple')
      .set(LEGAL_CONSENT_HEADER, LEGAL_VERSION)
      .send({ identityToken: identityToken(), nonce: NONCE })
      .expect(200);

    await client.get('/me').expect(200);
  });

  it('refuses to create an account without the legal consent', async () => {
    await signIn(identityToken())
      .expect(403)
      .expect(({ body }) => expect(body.code).toBe('signup_disabled'));
  });

  it('signs an existing account in without asking for the consent again', async () => {
    const user = await existingCustomer();

    const response = await signIn(identityToken()).expect(200);

    expect(response.body.user.id).toBe(user.id);
  });

  it('refuses a token that Apple did not issue for this nonce', async () => {
    await signIn(identityToken(), { consent: LEGAL_VERSION }, 'another-nonce')
      .expect(401)
      .expect(({ body }) => expect(body.code).toBe('INVALID_APPLE_TOKEN'));
  });

  it('refuses a token it does not know', async () => {
    await signIn('forged-token', { consent: LEGAL_VERSION }).expect(401);
  });

  it('refuses an identity whose email Apple did not verify', async () => {
    await signIn(identityToken({ emailVerified: false }), {
      consent: LEGAL_VERSION,
    })
      .expect(403)
      .expect(({ body }) => expect(body.code).toBe('email_not_verified'));
  });

  it('rejects a request without a nonce', async () => {
    await request(app.getHttpServer())
      .post('/auth/apple')
      .send({ identityToken: identityToken() })
      .expect(400);
  });
});
