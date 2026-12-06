import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import { UserRepository } from '../../../../user/domain/user.repository';
import { SignUpWithCredentialUseCase } from '../../../application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import { buildAuthTestApp } from '../../../testing/auth-test-app';
import { totpCode } from '../../../testing/totp';

const EMAIL = 'mfa-customer@example.com';
const PASSWORD = 'correct-password';
const RECOVERY_CODE_COUNT = 10;

describe('two-factor authentication', () => {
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

  const signIn = async () => {
    const client = request.agent(app.getHttpServer());
    await client
      .post('/auth/sign-in')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200);
    return client;
  };

  const enrolledCustomer = async () => {
    const client = await signIn();
    const { secret } = (await client.post('/auth/mfa/enroll').expect(201)).body;
    const { recoveryCodes } = (
      await client
        .post('/auth/mfa/confirm')
        .send({ code: totpCode(secret, -1) })
        .expect(200)
    ).body;
    return { secret, recoveryCodes: recoveryCodes as string[] };
  };

  it('reports that two-factor is off for a customer without an authenticator', async () => {
    const client = await signIn();

    await client
      .get('/auth/mfa')
      .expect(200)
      .expect({ enrolled: false, recoveryCodesRemaining: 0 });
  });

  it('reports the authenticator and how many recovery codes are left', async () => {
    const { recoveryCodes } = await enrolledCustomer();
    const client = await signIn();
    await client
      .post('/auth/mfa/verify')
      .send({ recoveryCode: recoveryCodes[0] })
      .expect(200);

    await client
      .get('/auth/mfa')
      .expect(200)
      .expect({ enrolled: true, recoveryCodesRemaining: 9 });
  });

  it('requires a session to enroll', async () => {
    await request(app.getHttpServer()).post('/auth/mfa/enroll').expect(401);
  });

  it('enrolls an authenticator and returns the recovery codes once the first code is right', async () => {
    const { recoveryCodes } = await enrolledCustomer();

    expect(recoveryCodes).toHaveLength(RECOVERY_CODE_COUNT);
  });

  it('keeps the authenticator inactive when the confirmation code is wrong', async () => {
    const client = await signIn();
    await client.post('/auth/mfa/enroll').expect(201);

    await client
      .post('/auth/mfa/confirm')
      .send({ code: '000000' })
      .expect(401)
      .expect(({ body }) => expect(body.code).toBe('INVALID_CODE'));

    const next = await signIn();
    await next.get('/me').expect(200);
  });

  it('turns later sign-ins into pending sessions until a valid code is sent', async () => {
    const { secret } = await enrolledCustomer();

    const client = await signIn();
    await client
      .get('/me')
      .expect(401)
      .expect(({ body }) => expect(body.errorCode).toBe('mfa_required'));

    await client
      .post('/auth/mfa/verify')
      .send({ code: totpCode(secret) })
      .expect(200);

    await client.get('/me').expect(200);
  });

  it('refuses a wrong code and leaves the session pending', async () => {
    await enrolledCustomer();
    const client = await signIn();

    await client
      .post('/auth/mfa/verify')
      .send({ code: '000000' })
      .expect(401)
      .expect(({ body }) => expect(body.code).toBe('INVALID_CODE'));

    await client.get('/me').expect(401);
  });

  it('accepts each recovery code once', async () => {
    const { recoveryCodes } = await enrolledCustomer();

    const first = await signIn();
    await first
      .post('/auth/mfa/verify')
      .send({ recoveryCode: recoveryCodes[0] })
      .expect(200);
    await first.get('/me').expect(200);

    const second = await signIn();
    await second
      .post('/auth/mfa/verify')
      .send({ recoveryCode: recoveryCodes[0] })
      .expect(401);
  });

  it('rejects a verification that carries neither a code nor a recovery code', async () => {
    await enrolledCustomer();
    const client = await signIn();

    await client.post('/auth/mfa/verify').send({}).expect(400);
  });

  it('disables the authenticator for a verified session with a fresh code, ending the other sessions', async () => {
    const { secret } = await enrolledCustomer();
    const other = await signIn();
    const client = await signIn();
    await client
      .post('/auth/mfa/verify')
      .send({ code: totpCode(secret) })
      .expect(200);

    await client
      .post('/auth/mfa/disable')
      .send({ code: totpCode(secret, 1) })
      .expect(204);

    await client.get('/me').expect(200);
    await other.get('/me').expect(401);
    const afterwards = await signIn();
    await afterwards.get('/me').expect(200);
  });

  it('refuses to disable the authenticator from a session that has not passed the second factor', async () => {
    const { secret } = await enrolledCustomer();
    const client = await signIn();

    await client
      .post('/auth/mfa/disable')
      .send({ code: totpCode(secret) })
      .expect(401);
  });
});
