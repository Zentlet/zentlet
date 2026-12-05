import { getTurnstileConfig } from './turnstile.config';

describe('turnstile config', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.TURNSTILE_SECRET_KEY;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('leaves the secret undefined when it is not set, which disables the captcha', () => {
    expect(getTurnstileConfig()).toEqual({ secretKey: undefined });
  });

  it('returns the secret when it is set', () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret';
    expect(getTurnstileConfig()).toEqual({ secretKey: 'secret' });
  });
});
