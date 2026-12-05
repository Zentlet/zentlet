import { getDatabaseConfig } from './database.config';

describe('database config', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('returns the database url', () => {
    process.env.DATABASE_URL = 'postgresql://localhost/test';
    expect(getDatabaseConfig()).toEqual({ url: 'postgresql://localhost/test' });
  });

  it.each([undefined, ''])('throws when DATABASE_URL is %j', (value) => {
    if (value === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = value;
    expect(() => getDatabaseConfig()).toThrow('DATABASE_URL');
  });
});
