import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import { UserRepository } from '../../../../users/domain/user.repository';
import { SignUpWithCredentialUseCase } from '../../../application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import { buildAuthTestApp } from '../../../testing/auth-test-app';

const EMAIL = 'passkey@example.com';
const PASSWORD = 'correct-password';

describe('passkeys', () => {
  let app: INestApplication;

  beforeEach(async () => {
    ({ app } = await buildAuthTestApp({ emailConfigured: true }));
    const { user } = await app.get(SignUpWithCredentialUseCase).execute({
      email: EMAIL,
      password: PASSWORD,
      name: 'Customer',
      acceptedLegalVersion: LEGAL_VERSION,
    });
    await app.get(UserRepository).markEmailVerified(user.id, EMAIL);
  });

  afterEach(async () => {
    await app.close();
  });

  const signedIn = async () => {
    const client = request.agent(app.getHttpServer());
    await client
      .post('/auth/sign-in')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200);
    return client;
  };

  it.each([
    ['post', '/auth/passkeys/registration/options'],
    ['get', '/auth/passkeys'],
  ] as const)('requires a session for %s %s', async (method, path) => {
    await request(app.getHttpServer())[method](path).expect(401);
  });

  it('offers registration options bound to the configured site', async () => {
    const client = await signedIn();

    const { body } = await client
      .post('/auth/passkeys/registration/options')
      .expect(200);

    expect(body.rp.id).toBe('app.example.com');
    expect(body.authenticatorSelection.userVerification).toBe('required');
    expect(body.challenge).toBeTruthy();
  });

  it('lists no passkeys for a customer that has none', async () => {
    const client = await signedIn();

    await client.get('/auth/passkeys').expect(200).expect([]);
  });

  it('offers sign-in options to anyone and ties them to the requesting browser', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/passkeys/authentication/options')
      .expect(200);

    expect(response.body.challenge).toBeTruthy();
    expect([response.headers['set-cookie']].flat().join(';')).toContain(
      'passkey_tx',
    );
  });

  it('refuses an answer that no passkey signed', async () => {
    await request(app.getHttpServer())
      .post('/auth/passkeys/authentication')
      .send({
        id: 'unknown',
        rawId: 'unknown',
        type: 'public-key',
        response: {
          clientDataJSON: '',
          authenticatorData: '',
          signature: '',
        },
      })
      .expect(401)
      .expect(({ body }) => expect(body.code).toBe('PASSKEY_REFUSED'));
  });
});
