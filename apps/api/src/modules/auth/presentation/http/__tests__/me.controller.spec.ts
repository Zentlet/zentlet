import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import type { FakeAppleIdentityVerifier } from '../../../infrastructure/credentials/fake-apple-identity-verifier';
import { SignUpWithCredentialUseCase } from '../../../application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import { LEGAL_CONSENT_HEADER } from '../../auth.constants';
import { buildAuthTestApp } from '../../../testing/auth-test-app';

const EMAIL = 'me-customer@example.com';
const PASSWORD = 'correct-password';

describe('GET /me', () => {
  let app: INestApplication;
  let appleIdentities: FakeAppleIdentityVerifier;

  beforeEach(async () => {
    ({ app, appleIdentities } = await buildAuthTestApp({
      emailConfigured: false,
    }));
  });

  afterEach(async () => {
    await app.close();
  });

  it('requires a session', async () => {
    await request(app.getHttpServer()).get('/me').expect(401);
  });

  it('describes the signed-in account: user, session expiry, password and onboarding', async () => {
    await app.get(SignUpWithCredentialUseCase).execute({
      email: EMAIL,
      password: PASSWORD,
      name: 'Customer',
      acceptedLegalVersion: LEGAL_VERSION,
    });
    const client = request.agent(app.getHttpServer());
    await client
      .post('/auth/sign-in')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200);

    const { body } = await client.get('/me').expect(200);

    expect(body.user.email).toBe(EMAIL);
    expect(new Date(body.session.expiresAt).getTime()).toBeGreaterThan(
      Date.now(),
    );
    expect(body.hasPassword).toBe(true);
    expect(body.onboardingCompletedAt).toBeNull();
  });

  it('reports no password for an account created with Apple', async () => {
    const nonce = 'raw-nonce-value';
    const identityToken = appleIdentities.issueToken(
      { subject: 'apple-subject', email: EMAIL, emailVerified: true },
      nonce,
    );
    const client = request.agent(app.getHttpServer());
    await client
      .post('/auth/apple')
      .set(LEGAL_CONSENT_HEADER, LEGAL_VERSION)
      .send({ identityToken, nonce })
      .expect(200);

    const { body } = await client.get('/me').expect(200);

    expect(body.hasPassword).toBe(false);
  });
});
