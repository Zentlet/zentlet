import { getGoogleConfig } from './google.config';

describe('google config', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('leaves both credentials undefined when neither is set', () => {
    expect(getGoogleConfig()).toEqual({ clientId: undefined, clientSecret: undefined });
  });

  it('returns the credentials when both are set', () => {
    process.env.GOOGLE_CLIENT_ID = 'id';
    process.env.GOOGLE_CLIENT_SECRET = 'secret';
    expect(getGoogleConfig()).toEqual({ clientId: 'id', clientSecret: 'secret' });
  });

  it.each([
    ['GOOGLE_CLIENT_ID'],
    ['GOOGLE_CLIENT_SECRET'],
  ])('throws when only %s is set', (present) => {
    process.env[present] = 'value';
    expect(() => getGoogleConfig()).toThrow('must be set together');
  });
});
