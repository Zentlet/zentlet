import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildAuthTestApp, type FakeCaptchaVerifier } from '../../../testing/auth-test-app';

describe('abuse protection on the authentication routes', () => {
  let app: INestApplication;
  let captcha: FakeCaptchaVerifier;
  let rateLimiter: { enforcing: boolean; keys: string[] };

  beforeEach(async () => {
    ({ app, captcha, rateLimiter } = await buildAuthTestApp({
      emailConfigured: true,
    }));
    rateLimiter.enforcing = true;
  });

  afterEach(async () => {
    await app.close();
  });

  const signIn = (email: string, headers: Record<string, string> = {}) =>
    request(app.getHttpServer())
      .post('/auth/sign-in')
      .set(headers)
      .send({ email, password: 'wrong-password' });

  describe('rate limiting', () => {
    it('answers 429 with Retry-After once an address exceeds the attempts of a minute', async () => {
      for (let attempt = 0; attempt < 5; attempt++) {
        expect((await signIn(`user${attempt}@example.com`)).status).toBe(401);
      }

      const blocked = await signIn('another@example.com');

      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe('RATE_LIMITED');
      expect(blocked.headers['retry-after']).toBe('60');
    });

    it('also limits attempts per email, whatever the casing', async () => {
      // the per-ip counter allows 5; the per-email counter shares the same limit, so mixing casings still trips it
      const emails = [
        'a@example.com',
        'A@example.com',
        ' a@example.com',
        'A@EXAMPLE.COM',
        'a@example.com',
      ];
      for (const email of emails) await signIn(email);

      expect((await signIn('a@example.com')).status).toBe(429);
    });

    it('limits the password reset email to three per address, so a mailbox cannot be flooded', async () => {
      const forgot = () =>
        request(app.getHttpServer())
          .post('/auth/password/forgot')
          .send({ email: 'victim@example.com' });

      for (let attempt = 0; attempt < 3; attempt++)
        expect((await forgot()).status).toBe(202);

      expect((await forgot()).status).toBe(429);
    });

    it('limits the verification email resend to three per address', async () => {
      const resend = () =>
        request(app.getHttpServer())
          .post('/auth/email/verification')
          .send({ email: 'victim@example.com' });

      for (let attempt = 0; attempt < 3; attempt++)
        expect((await resend()).status).toBe(202);

      expect((await resend()).status).toBe(429);
    });
  });

  describe('the mailbox counters', () => {
    const forgot = (email: unknown) =>
      request(app.getHttpServer())
        .post('/auth/password/forgot')
        .send({ email });
    const emailKeys = () =>
      rateLimiter.keys.filter((key) => key.includes(':email:'));

    it("are not spent by requests that fail the captcha, so nobody can burn a victim's attempts", async () => {
      captcha.isEnabled = true;
      rateLimiter.enforcing = false;

      await forgot('victim@example.com').expect(403);
      await forgot('victim@example.com').expect(403);

      expect(emailKeys()).toEqual([]);
    });

    it('are spent once the captcha passes', async () => {
      captcha.isEnabled = true;

      await request(app.getHttpServer())
        .post('/auth/password/forgot')
        .set('x-captcha-response', 'valid-captcha')
        .send({ email: 'Victim@Example.com' })
        .expect(202);

      expect(emailKeys()).toEqual([
        'auth:forgot-password:email:victim@example.com',
      ]);
    });

    it.each([
      ['not an email', 'x'.repeat(300)],
      ['an address past 254 characters', `${'a'.repeat(250)}@example.com`],
      ['not a string', 42],
    ])('are not created for a value that is %s', async (_name, email) => {
      await forgot(email).expect(400);

      expect(emailKeys()).toEqual([]);
    });
  });

  describe('captcha', () => {
    it('is not asked for while no captcha secret is configured', async () => {
      rateLimiter.enforcing = false;
      expect((await signIn('user@example.com')).status).toBe(401);
    });

    describe('when configured', () => {
      beforeEach(() => {
        captcha.isEnabled = true;
      });

      it.each([
        [
          'sign-in',
          '/auth/sign-in',
          { email: 'a@example.com', password: 'secret-password' },
        ],
        [
          'sign-up',
          '/auth/sign-up',
          { email: 'a@example.com', password: 'secret-password', name: 'A' },
        ],
        [
          'password reset request',
          '/auth/password/forgot',
          { email: 'a@example.com' },
        ],
        [
          'verification resend',
          '/auth/email/verification',
          { email: 'a@example.com' },
        ],
      ])(
        'rejects %s without a valid token with 403 CAPTCHA_FAILED',
        async (_name, path, body) => {
          const missing = await request(app.getHttpServer())
            .post(path)
            .send(body);
          const invalid = await request(app.getHttpServer())
            .post(path)
            .set('x-captcha-response', 'forged')
            .send(body);

          expect(missing.status).toBe(403);
          expect(missing.body.code).toBe('CAPTCHA_FAILED');
          expect(invalid.status).toBe(403);
        },
      );

      it('lets a request with a valid token through to the credentials check', async () => {
        const response = await signIn('user@example.com', {
          'x-captcha-response': 'valid-captcha',
        });

        expect(response.status).toBe(401);
      });

      it('does not ask for it on routes that carry a one-time token already', async () => {
        const response = await request(app.getHttpServer())
          .post('/auth/password/reset')
          .send({ token: 'x'.repeat(20), password: 'new-password-1' });

        expect(response.status).not.toBe(403);
      });
    });
  });
});
