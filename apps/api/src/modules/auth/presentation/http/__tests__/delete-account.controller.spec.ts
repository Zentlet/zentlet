import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SignUpWithCredentialUseCase } from '../../../application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import { UserRepository } from '../../../../users/domain/user.repository';
import { buildAuthTestApp } from '../../../testing/auth-test-app';

const EMAIL = 'customer@example.com';
const PASSWORD = 'correct-password';

describe('DELETE /me', () => {
  let app: INestApplication;
  let calls: string[];
  let accountCleanup: Awaited<
    ReturnType<typeof buildAuthTestApp>
  >['accountCleanup'];
  let userId: string;

  beforeEach(async () => {
    ({ app, accountCleanup } = await buildAuthTestApp({
      emailConfigured: false,
    }));
    calls = accountCleanup.calls;
    const { user } = await app.get(SignUpWithCredentialUseCase).execute({
      email: EMAIL,
      password: PASSWORD,
      name: 'Customer',
      acceptedLegalVersion: LEGAL_VERSION,
    });
    userId = user.id;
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

  it('requires a session', async () => {
    await request(app.getHttpServer())
      .delete('/me')
      .send({ password: PASSWORD })
      .expect(401);
  });

  it('deletes the account when the password is right: cancels billing, hands lists over, ends the session', async () => {
    const client = await signedIn();

    await client.delete('/me').send({ password: PASSWORD }).expect(204);

    expect(calls).toEqual([`cancel:${userId}:system`, `hand-over:${userId}`]);
    expect(await app.get(UserRepository).findById(userId)).toBeNull();
    await client.get('/me').expect(401);
  });

  it.each([
    ['is wrong', { password: 'wrong-password' }],
    ['is missing', {}],
  ])(
    'keeps the account and answers 400 INVALID_PASSWORD when the password %s',
    async (_name, body) => {
      const client = await signedIn();

      const response = await client.delete('/me').send(body).expect(400);

      expect(response.body.code).toBe('INVALID_PASSWORD');
      expect(calls).toEqual([]);
      expect(await app.get(UserRepository).findById(userId)).not.toBeNull();
    },
  );

  it('keeps the account when the subscription cannot be cancelled', async () => {
    const client = await signedIn();
    accountCleanup.failCancel = true;

    await client.delete('/me').send({ password: PASSWORD }).expect(500);

    expect(await app.get(UserRepository).findById(userId)).not.toBeNull();
    expect(calls).toEqual([]);
  });
});
