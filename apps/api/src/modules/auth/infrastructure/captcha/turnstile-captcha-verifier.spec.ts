import { describe, expect, it } from 'vitest';
import { FakeLogger } from '../../../../shared/infrastructure/logger/fake-logger';
import { TurnstileCaptchaVerifier } from './turnstile-captcha-verifier';

describe('TurnstileCaptchaVerifier', () => {
  describe('onModuleInit', () => {
    it('refuses to start in production when TURNSTILE_SECRET_KEY is missing', () => {
      const verifier = new TurnstileCaptchaVerifier(
        { secretKey: undefined },
        { nodeEnv: 'production' },
        new FakeLogger(),
      );

      expect(() => verifier.onModuleInit()).toThrow(/TURNSTILE_SECRET_KEY/);
    });

    it('starts fine outside production even without the secret', () => {
      const verifier = new TurnstileCaptchaVerifier(
        { secretKey: undefined },
        { nodeEnv: 'test' },
        new FakeLogger(),
      );

      expect(() => verifier.onModuleInit()).not.toThrow();
    });

    it('starts fine in production once the secret is configured', () => {
      const verifier = new TurnstileCaptchaVerifier(
        { secretKey: 'a-real-secret' },
        { nodeEnv: 'production' },
        new FakeLogger(),
      );

      expect(() => verifier.onModuleInit()).not.toThrow();
    });
  });
});
