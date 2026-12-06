import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Email } from '../../../../../shared/infrastructure/email/email';
import { UserRepository } from '../../../../users/domain/user.repository';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import { SignUpWithCredentialUseCase } from '../../../application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import { buildAuthTestApp, tokenFrom } from '../../../testing/auth-test-app';

const EMAIL = 'magic@example.com';
const CODE_ATTEMPTS_BEFORE_LOCK = 5;

const codeFrom = (email: Email | undefined): string => {
  const code = email?.subject.match(/^(\d{6}) /)?.[1];
  if (!code) {
    throw new Error('No sign-in code in the email');
  }
  return code;
};

describe('magic link sign-in', () => {
  let app: INestApplication;
  let outbox: Email[];

  beforeEach(async () => {
    ({ app, outbox } = await buildAuthTestApp({ emailConfigured: true }));
    const { user } = await app.get(SignUpWithCredentialUseCase).execute({
      email: EMAIL,
      password: 'correct-password',
      name: 'Customer',
      acceptedLegalVersion: LEGAL_VERSION,
    });
    await app.get(UserRepository).markEmailVerified(user.id, EMAIL);
    outbox.length = 0;
  });

  afterEach(async () => {
    await app.close();
  });

  const requestLink = async (email = EMAIL) => {
    const client = request.agent(app.getHttpServer());
    await client.post('/auth/magic-link').send({ email }).expect(202);
    return client;
  };

  it('emails a link and a code to a verified account and answers 202', async () => {
    await requestLink();

    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe(EMAIL);
    expect(tokenFrom(outbox[0])).toBeTruthy();
    expect(codeFrom(outbox[0])).toMatch(/^\d{6}$/);
  });

  it.each([['an unknown address', 'nobody@example.com']])(
    'answers 202 and sends nothing for %s',
    async (_name, email) => {
      await requestLink(email);

      expect(outbox).toHaveLength(0);
    },
  );

  it('signs in with the link in the browser that asked for it', async () => {
    const client = await requestLink();

    await client
      .post('/auth/magic-link/consume')
      .send({ token: tokenFrom(outbox[0]) })
      .expect(200)
      .expect(({ body }) => {
        expect(body.redirectTo).toBe('/');
        expect(body.mfaRequired).toBe(false);
      });

    await client.get('/me').expect(200);
  });

  it('refuses the link in another browser', async () => {
    await requestLink();

    await request(app.getHttpServer())
      .post('/auth/magic-link/consume')
      .send({ token: tokenFrom(outbox[0]) })
      .expect(401);
  });

  it('refuses a link that was already used', async () => {
    const client = await requestLink();
    const token = tokenFrom(outbox[0]);
    await client.post('/auth/magic-link/consume').send({ token }).expect(200);

    await client.post('/auth/magic-link/consume').send({ token }).expect(401);
  });

  it('signs in with the emailed code in the browser that asked for it', async () => {
    const client = await requestLink();

    await client
      .post('/auth/magic-link/code')
      .send({ email: EMAIL, code: codeFrom(outbox[0]) })
      .expect(200);

    await client.get('/me').expect(200);
  });

  it('spends the link when the code signs in', async () => {
    const client = await requestLink();
    await client
      .post('/auth/magic-link/code')
      .send({ email: EMAIL, code: codeFrom(outbox[0]) })
      .expect(200);

    await client
      .post('/auth/magic-link/consume')
      .send({ token: tokenFrom(outbox[0]) })
      .expect(401);
  });

  it('refuses a wrong code', async () => {
    const client = await requestLink();

    await client
      .post('/auth/magic-link/code')
      .send({ email: EMAIL, code: '000000' })
      .expect(401)
      .expect(({ body }) => expect(body.code).toBe('INVALID_CODE'));
  });

  it('locks the code after too many guesses, right ones included', async () => {
    const client = await requestLink();
    const rightCode = codeFrom(outbox[0]);
    const wrongCode = rightCode === '000000' ? '111111' : '000000';

    for (let attempt = 0; attempt < CODE_ATTEMPTS_BEFORE_LOCK; attempt += 1) {
      await client
        .post('/auth/magic-link/code')
        .send({ email: EMAIL, code: wrongCode })
        .expect(401);
    }

    await client
      .post('/auth/magic-link/code')
      .send({ email: EMAIL, code: rightCode })
      .expect(401);
  });

  it('refuses an account whose address was never verified', async () => {
    const email = 'unverified@example.com';
    await app.get(SignUpWithCredentialUseCase).execute({
      email,
      password: 'correct-password',
      name: 'Unverified',
      acceptedLegalVersion: LEGAL_VERSION,
    });
    outbox.length = 0;

    await requestLink(email);

    expect(outbox).toHaveLength(0);
  });
});
