import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeLogger } from '../../../../shared/infrastructure/logger/fake-logger';
import { TurnstileCaptchaVerifier } from './turnstile-captcha-verifier';

describe('TurnstileCaptchaVerifier', () => {
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  describe('onModuleInit', () => {
    it('refuses to start in production when TURNSTILE_SECRET_KEY is missing', () => {
      process.env.NODE_ENV = 'production';
      const verifier = new TurnstileCaptchaVerifier(
        { secretKey: undefined },
        new FakeLogger(),
      );

      expect(() => verifier.onModuleInit()).toThrow(/TURNSTILE_SECRET_KEY/);
    });

    it('starts fine outside production even without the secret', () => {
      process.env.NODE_ENV = 'test';
      const verifier = new TurnstileCaptchaVerifier(
        { secretKey: undefined },
        new FakeLogger(),
      );

      expect(() => verifier.onModuleInit()).not.toThrow();
    });

    it('starts fine in production once the secret is configured', () => {
      process.env.NODE_ENV = 'production';
      const verifier = new TurnstileCaptchaVerifier(
        { secretKey: 'a-real-secret' },
        new FakeLogger(),
      );

      expect(() => verifier.onModuleInit()).not.toThrow();
    });
  });
});
