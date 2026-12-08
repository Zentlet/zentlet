import { describe, expect, it } from 'vitest';
import { buildAuthenticationOptions } from './authentication-options';

describe('buildAuthenticationOptions', () => {
  const none = { clientId: undefined, clientSecret: undefined };
  const base = {
    trustedOrigins: ['https://app.example.com'],
    appUrl: 'https://app.example.com',
    apiBaseUrl: 'https://api.example.com',
    google: none,
    github: none,
    jwtSecret: 's'.repeat(32),
  };
  const options = buildAuthenticationOptions(base);

  it('enables email verification and password reset, pointing at the web app pages', () => {
    expect(options.emailVerification).toEqual({
      url: 'https://app.example.com/verify-email',
    });
    expect(options.passwordReset).toEqual({
      url: 'https://app.example.com/reset-password',
    });
  });

  it('keeps the session lifetimes and the trusted origins', () => {
    expect(options.session).toMatchObject({
      absoluteTtl: '30d',
      idleTtl: '7d',
      trustedOrigins: ['https://app.example.com'],
    });
  });

  it('signs 15 minute access tokens for the mobile app with the JWT secret', () => {
    expect(options.accessToken).toEqual({
      key: 's'.repeat(32),
      issuer: 'zentlet-api',
      audience: 'zentlet-app',
      ttl: '15m',
    });
    expect(options.refreshToken).toEqual({ ttl: '30d', absoluteTtl: '90d' });
  });

  describe('oauth providers', () => {
    const providersOf = (
      settings: Parameters<typeof buildAuthenticationOptions>[0],
    ) =>
      Object.keys(
        buildAuthenticationOptions(settings).oidc?.providers ?? {},
      ).sort();

    it('registers no provider when no credentials are configured', () => {
      expect(providersOf(base)).toEqual([]);
    });

    it('registers a sign-in and a sign-up variant of each configured provider', () => {
      const google = { clientId: 'g-id', clientSecret: 'g-secret' };
      const github = { clientId: 'h-id', clientSecret: 'h-secret' };

      expect(providersOf({ ...base, google })).toEqual([
        'google',
        'google-signup',
      ]);
      expect(providersOf({ ...base, github })).toEqual([
        'github',
        'github-signup',
      ]);
      expect(providersOf({ ...base, google, github })).toEqual([
        'github',
        'github-signup',
        'google',
        'google-signup',
      ]);
    });

    it('points the callback at the API and lands on the web app afterwards', () => {
      const withGoogle = buildAuthenticationOptions({
        ...base,
        google: { clientId: 'id', clientSecret: 'secret' },
      });

      expect(withGoogle.oidc?.callbackUrl).toBe(
        'https://api.example.com/auth/oidc/:provider/callback',
      );
      expect(withGoogle.oidc?.redirectAfterLogin).toBe(
        'https://app.example.com',
      );
    });

    it('fails at startup when a provider is configured but API_BASE_URL is not', () => {
      expect(() =>
        buildAuthenticationOptions({
          ...base,
          apiBaseUrl: undefined,
          google: { clientId: 'id', clientSecret: 'secret' },
        }),
      ).toThrow('API_BASE_URL');
    });
  });
});
