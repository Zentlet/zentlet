import { getAppleConfig } from './apple.config';

describe('apple config', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('returns the bundle id', () => {
    process.env.APPLE_BUNDLE_ID = 'com.zentlet.app';
    expect(getAppleConfig()).toEqual({ bundleId: 'com.zentlet.app' });
  });

  it.each([undefined, ''])('throws when APPLE_BUNDLE_ID is %j', (value) => {
    if (value === undefined) delete process.env.APPLE_BUNDLE_ID;
    else process.env.APPLE_BUNDLE_ID = value;
    expect(() => getAppleConfig()).toThrow('APPLE_BUNDLE_ID');
  });
});
