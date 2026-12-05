import { getAppConfig } from './app.config';

describe('app config', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.NODE_ENV;
    delete process.env.PORT;
    delete process.env.API_BASE_URL;
    delete process.env.LOG_LEVEL;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults nodeEnv to development when NODE_ENV is not set', () => {
    expect(getAppConfig().nodeEnv).toBe('development');
  });

  it('returns the value of NODE_ENV', () => {
    process.env.NODE_ENV = 'production';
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
});
