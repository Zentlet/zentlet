import { getGitHubConfig } from './github.config';

describe('github config', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.GITHUB_CLIENT_ID;
    delete process.env.GITHUB_CLIENT_SECRET;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('leaves both credentials undefined when neither is set', () => {
    expect(getGitHubConfig()).toEqual({
      clientId: undefined,
      clientSecret: undefined,
    });
  });

  it('returns the credentials when both are set', () => {
    process.env.GITHUB_CLIENT_ID = 'id';
    process.env.GITHUB_CLIENT_SECRET = 'secret';
    expect(getGitHubConfig()).toEqual({
      clientId: 'id',
      clientSecret: 'secret',
    });
  });

  it.each([['GITHUB_CLIENT_ID'], ['GITHUB_CLIENT_SECRET']])(
    'throws when only %s is set',
    (present) => {
      process.env[present] = 'value';
      expect(() => getGitHubConfig()).toThrow('must be set together');
    },
  );
});
