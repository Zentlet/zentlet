import { getAppConfig } from './app.config';

describe('app config', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.NODE_ENV;
    delete process.env.PORT;
    delete process.env.API_BASE_URL;
    delete process.env.TRUST_PROXY_HOPS;
    delete process.env.TOTP_ENCRYPTION_KEY;
    delete process.env.JWT_SECRET;
    delete process.env.LOG_LEVEL;
    delete process.env.TRUSTED_ORIGINS;
    delete process.env.APP_URL;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults nodeEnv to development when NODE_ENV is not set', () => {
    expect(getAppConfig().nodeEnv).toBe('development');
  });

  it('returns the value of NODE_ENV', () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_URL = 'https://app.example.com';
    process.env.TOTP_ENCRYPTION_KEY = 'x'.repeat(32);
    process.env.JWT_SECRET = 'j'.repeat(32);
    expect(getAppConfig().nodeEnv).toBe('production');
  });

  it.each(['invalid', ''])('throws when NODE_ENV is %j', (value) => {
    process.env.NODE_ENV = value;
    expect(() => getAppConfig()).toThrow('NODE_ENV');
  });

  it('defaults port to 3001 when PORT is not set', () => {
    expect(getAppConfig().port).toBe(3001);
  });

  it('returns PORT as a number', () => {
    process.env.PORT = '4000';
    expect(getAppConfig().port).toBe(4000);
  });

  it.each(['invalid', '-3000', '65536'])('throws when PORT is %j', (value) => {
    process.env.PORT = value;
    expect(() => getAppConfig()).toThrow('PORT');
  });

  it('returns API_BASE_URL when it is a valid url', () => {
    process.env.API_BASE_URL = 'https://api.example.com';
    expect(getAppConfig().apiBaseUrl).toBe('https://api.example.com');
  });

  it('throws when API_BASE_URL is not a url', () => {
    process.env.API_BASE_URL = 'not-a-url';
    expect(() => getAppConfig()).toThrow('API_BASE_URL');
  });

  it('throws when LOG_LEVEL is invalid', () => {
    process.env.LOG_LEVEL = 'loud';
    expect(() => getAppConfig()).toThrow('LOG_LEVEL');
  });

  it('defaults trustedOrigins to an empty list', () => {
    expect(getAppConfig().trustedOrigins).toEqual([]);
  });

  it('splits TRUSTED_ORIGINS by comma', () => {
    process.env.TRUSTED_ORIGINS =
      'https://app.example.com, http://localhost:3000';
    expect(getAppConfig().trustedOrigins).toEqual([
      'https://app.example.com',
      'http://localhost:3000',
    ]);
  });

  it('throws when TRUSTED_ORIGINS contains an invalid url', () => {
    process.env.TRUSTED_ORIGINS = 'https://app.example.com,nope';
    expect(() => getAppConfig()).toThrow('TRUSTED_ORIGINS');
  });

  it('defaults appUrl to localhost outside production', () => {
    expect(getAppConfig().appUrl).toBe('http://localhost:3000');
  });

  it('returns APP_URL without a trailing slash', () => {
    process.env.APP_URL = 'https://app.example.com/';
    expect(getAppConfig().appUrl).toBe('https://app.example.com');
  });

  it('returns API_BASE_URL without a trailing slash', () => {
    process.env.API_BASE_URL = 'https://api.example.com/';
    expect(getAppConfig().apiBaseUrl).toBe('https://api.example.com');
  });

  it('trusts no proxy unless TRUST_PROXY_HOPS says how many to trust', () => {
    expect(getAppConfig().trustProxyHops).toBe(0);
    process.env.TRUST_PROXY_HOPS = '1';
    expect(getAppConfig().trustProxyHops).toBe(1);
  });

  it('throws when TRUST_PROXY_HOPS is not a number', () => {
    process.env.TRUST_PROXY_HOPS = 'true';
    expect(() => getAppConfig()).toThrow('TRUST_PROXY_HOPS');
  });

  it('throws when APP_URL is not a url', () => {
    process.env.APP_URL = 'nope';
    expect(() => getAppConfig()).toThrow('APP_URL');
  });

  it('requires APP_URL in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.TOTP_ENCRYPTION_KEY = 'x'.repeat(32);
    expect(() => getAppConfig()).toThrow('APP_URL');
  });

  it('requires TOTP_ENCRYPTION_KEY in production so two-factor cannot be silently off', () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_URL = 'https://app.example.com';
    expect(() => getAppConfig()).toThrow('TOTP_ENCRYPTION_KEY');
  });

  it('does not require TOTP_ENCRYPTION_KEY outside production', () => {
    expect(getAppConfig().totpEncryptionKey).toBeUndefined();
  });

  it('requires JWT_SECRET in production so mobile sessions survive a restart', () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_URL = 'https://app.example.com';
    process.env.TOTP_ENCRYPTION_KEY = 'x'.repeat(32);
    expect(() => getAppConfig()).toThrow('JWT_SECRET');
  });

  it('rejects a JWT_SECRET shorter than 32 characters', () => {
    process.env.JWT_SECRET = 'short';
    expect(() => getAppConfig()).toThrow('JWT_SECRET');
  });

  it('uses a random JWT secret outside production when none is set', () => {
    expect(getAppConfig().jwtSecret).toHaveLength(64);
    expect(getAppConfig().jwtSecret).not.toBe(getAppConfig().jwtSecret);
  });
});
