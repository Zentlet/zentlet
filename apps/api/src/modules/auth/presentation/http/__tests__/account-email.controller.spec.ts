import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Email } from '../../../../../shared/infrastructure/email/email';
import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import { AccountRepository } from '../../../domain/account/account.repository';
import { UserRepository } from '../../../../user/domain/user.repository';
import { LEGAL_CONSENT_HEADER } from '../../auth.constants';
import { buildAuthTestApp, tokenFrom } from '../../../testing/auth-test-app';

const PASSWORD = 'correct-password';
const NEW_PASSWORD = 'brand-new-password';

describe('account emails (email provider configured)', () => {
  let app: INestApplication;
  let outbox: Email[];
  let emailFaults: { failSend: boolean };
  let counter = 0;

  beforeAll(async () => {
    ({ app, outbox, emailFaults } = await buildAuthTestApp({
      emailConfigured: true,
    }));
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const newEmail = () => `customer-${(counter += 1)}@example.com`;
  const emailsTo = (address: string) =>
    outbox.filter((email) => email.to === address);

  const signUp = (email: string) =>
    http()
      .post('/auth/sign-up')
      .set(LEGAL_CONSENT_HEADER, LEGAL_VERSION)
      .send({ name: 'Customer', email, password: PASSWORD });

  const signUpAndVerify = async (email: string) => {
    await signUp(email).expect(201);
    await http()
      .post('/auth/email/verify')
      .send({ token: tokenFrom(emailsTo(email).at(-1)) })
      .expect(200);
  };

  describe('sign-up', () => {
    it('creates the account without a session and emails a verification link', async () => {
      const email = newEmail();

      const response = await signUp(email).expect(201);

      expect(response.body.emailVerificationRequired).toBe(true);
      expect(response.headers['set-cookie']).toBeUndefined();
      expect(emailsTo(email)).toHaveLength(1);
      expect(emailsTo(email)[0].text).toContain(
        'https://app.example.com/verify-email?token=',
      );
    });

    it('answers an already-registered email with the exact same body as a new sign-up, and does not email the existing owner', async () => {
      const email = newEmail();
      await signUp(email).expect(201);

      const response = await signUp(email).expect(201);

      expect(response.body).toEqual({ emailVerificationRequired: true });
      expect(response.headers['set-cookie']).toBeUndefined();
      expect(emailsTo(email)).toHaveLength(1);
    });

    it('still creates the account when the email provider fails to send the verification link', async () => {
      const email = newEmail();
      emailFaults.failSend = true;
      const unhandledRejections: unknown[] = [];
      const onUnhandledRejection = (reason: unknown) =>
        unhandledRejections.push(reason);
      process.on('unhandledRejection', onUnhandledRejection);
      const errorSpy = vi.spyOn(app.get(Logger), 'error');

      const response = await signUp(email).expect(201);

      expect(response.body.emailVerificationRequired).toBe(true);
      await vi.waitFor(() =>
        expect(errorSpy).toHaveBeenCalledWith(
          expect.anything(),
          'auth.verification_email_failed',
        ),
      );

      process.off('unhandledRejection', onUnhandledRejection);
      emailFaults.failSend = false;
      errorSpy.mockRestore();
      expect(unhandledRejections).toHaveLength(0);
      expect(emailsTo(email)).toHaveLength(0);
    });
  });

  describe('verify email', () => {
    it('verifies the address without signing anyone in, and burns the link', async () => {
      const email = newEmail();
      await signUp(email).expect(201);
      const token = tokenFrom(emailsTo(email)[0]);
      const client = request.agent(app.getHttpServer());

      const response = await client
        .post('/auth/email/verify')
        .send({ token })
        .expect(200);

      expect(response.body).toEqual({ email, emailVerified: true });
      expect(response.headers['set-cookie']).toBeUndefined();
      await client.get('/me').expect(401);
      await http().post('/auth/email/verify').send({ token }).expect(400);
      await http()
        .post('/auth/sign-in')
        .send({ email, password: PASSWORD })
        .expect(200);
    });

    it('rejects an unknown token with 400', async () => {
      await http()
        .post('/auth/email/verify')
        .send({ token: 'nope' })
        .expect(400);
    });
  });

  describe('sign-in', () => {
    it('refuses an unverified address with EMAIL_NOT_VERIFIED and sends a new link', async () => {
      const email = newEmail();
      await signUp(email).expect(201);

      const response = await http()
        .post('/auth/sign-in')
        .send({ email, password: PASSWORD })
        .expect(403);

      expect(response.body.code).toBe('EMAIL_NOT_VERIFIED');
      expect(response.headers['set-cookie']).toBeUndefined();
      expect(emailsTo(email)).toHaveLength(2);
    });

    it('lets a verified customer in', async () => {
      const email = newEmail();
      await signUpAndVerify(email);

      await http()
        .post('/auth/sign-in')
        .send({ email, password: PASSWORD })
        .expect(200);
    });

    it('does not reveal whether the address is verified to someone with a wrong password', async () => {
      const email = newEmail();
      await signUp(email).expect(201);

      await http()
        .post('/auth/sign-in')
        .send({ email, password: 'wrong-password' })
        .expect(401);
      expect(emailsTo(email)).toHaveLength(1);
    });

    it('treats the email case-insensitively', async () => {
      const email = newEmail();
      await signUpAndVerify(email);

      await http()
        .post('/auth/sign-in')
        .send({ email: email.toUpperCase(), password: PASSWORD })
        .expect(200);
    });
  });

  describe('resend verification', () => {
    it('answers 202 for everyone and only emails an existing, unverified account', async () => {
      const unverified = newEmail();
      const verified = newEmail();
      await signUp(unverified).expect(201);
      await signUpAndVerify(verified);
      const before = outbox.length;

      await http()
        .post('/auth/email/verification')
        .send({ email: unverified })
        .expect(202);
      await http()
        .post('/auth/email/verification')
        .send({ email: verified })
        .expect(202);
      await http()
        .post('/auth/email/verification')
        .send({ email: 'ghost@example.com' })
        .expect(202);

      await vi.waitFor(() => expect(emailsTo(unverified)).toHaveLength(2));
      expect(outbox.length).toBe(before + 1);
    });
  });

  describe('password reset', () => {
    it('answers 202 for any address and only emails an existing account', async () => {
      const email = newEmail();
      await signUpAndVerify(email);
      const before = outbox.length;

      await http().post('/auth/password/forgot').send({ email }).expect(202);
      await http()
        .post('/auth/password/forgot')
        .send({ email: 'ghost@example.com' })
        .expect(202);

      await vi.waitFor(() => expect(emailsTo(email)).toHaveLength(2));
      expect(outbox.length).toBe(before + 1);
      expect(emailsTo(email).at(-1)?.text).toContain(
        'https://app.example.com/reset-password?token=',
      );
    });

    it('sets the new password, burns the link and ends the existing sessions', async () => {
      const email = newEmail();
      await signUpAndVerify(email);
      const signedIn = request.agent(app.getHttpServer());
      await signedIn
        .post('/auth/sign-in')
        .send({ email, password: PASSWORD })
        .expect(200);
      await http().post('/auth/password/forgot').send({ email }).expect(202);
      await vi.waitFor(() => expect(emailsTo(email)).toHaveLength(2));
      const token = tokenFrom(emailsTo(email).at(-1));

      await http()
        .post('/auth/password/reset')
        .send({ token, password: NEW_PASSWORD })
        .expect(200);

      await http()
        .post('/auth/sign-in')
        .send({ email, password: PASSWORD })
        .expect(401);
      await http()
        .post('/auth/sign-in')
        .send({ email, password: NEW_PASSWORD })
        .expect(200);
      await signedIn.get('/me').expect(401);
      await http()
        .post('/auth/password/reset')
        .send({ token, password: 'another-password' })
        .expect(400);
    });

    it('rejects an unknown token and a too short password with 400', async () => {
      await http()
        .post('/auth/password/reset')
        .send({ token: 'nope', password: NEW_PASSWORD })
        .expect(400);
      await http()
        .post('/auth/password/reset')
        .send({ token: 'nope', password: 'short' })
        .expect(400);
    });

    it('lets an account that has no password (e.g. created with Apple) set one, proving the address', async () => {
      const email = newEmail();
      const users = app.get(UserRepository);
      const accounts = app.get(AccountRepository);
      const now = new Date();
      const user = await users.create({
        id: crypto.randomUUID(),
        email,
        name: 'Apple User',
        emailVerified: false,
        image: null,
        createdAt: now,
        updatedAt: now,
      });
      await http().post('/auth/password/forgot').send({ email }).expect(202);
      await vi.waitFor(() => expect(emailsTo(email)).toHaveLength(1));

      await http()
        .post('/auth/password/reset')
        .send({ token: tokenFrom(emailsTo(email)[0]), password: NEW_PASSWORD })
        .expect(200);

      expect(
        (await accounts.findCredentialByUserId(user.id))?.password,
      ).toBeTruthy();
      await http()
        .post('/auth/sign-in')
        .send({ email, password: NEW_PASSWORD })
        .expect(200);
    });
  });
});

describe('account emails (no email provider configured)', () => {
  let app: INestApplication;
  let outbox: Email[];

  beforeAll(async () => {
    ({ app, outbox } = await buildAuthTestApp({ emailConfigured: false }));
  });

  afterAll(async () => {
    await app.close();
  });

  it('signs the customer in right after sign-up and sends no email', async () => {
    const client = request.agent(app.getHttpServer());

    const response = await client
      .post('/auth/sign-up')
      .set(LEGAL_CONSENT_HEADER, LEGAL_VERSION)
      .send({ name: 'Customer', email: 'solo@example.com', password: PASSWORD })
      .expect(201);

    expect(response.headers['set-cookie']?.[0]).toMatch(/^sid=/);
    expect(response.body.emailVerificationRequired).toBeUndefined();
    await client.get('/me').expect(200);
    expect(outbox).toHaveLength(0);
  });

  it('lets an unverified customer sign in', async () => {
    await request(app.getHttpServer())
      .post('/auth/sign-in')
      .send({ email: 'solo@example.com', password: PASSWORD })
      .expect(200);
  });
});
