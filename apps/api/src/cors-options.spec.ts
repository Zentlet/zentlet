import { describe, expect, it } from 'vitest';
import { buildCorsOptions } from './cors-options';

const APP_URL = 'https://app.example.com';

describe('buildCorsOptions', () => {
  it('allows the web app and the trusted origins, without duplicates', () => {
    const options = buildCorsOptions({
      appUrl: APP_URL,
      trustedOrigins: ['https://admin.example.com', APP_URL],
    });

    expect(options.origin).toEqual([APP_URL, 'https://admin.example.com']);
  });

  it('never allows any other origin, Apple included', () => {
    const options = buildCorsOptions({ appUrl: APP_URL, trustedOrigins: [] });

    expect(options.origin).not.toContain('https://appleid.apple.com');
    expect(options.origin).not.toContain('*');
  });

  it('sends the session cookie along', () => {
    const options = buildCorsOptions({ appUrl: APP_URL, trustedOrigins: [] });

    expect(options.credentials).toBe(true);
  });

  it('lets the browser send the captcha and legal consent headers and read Retry-After', () => {
    const options = buildCorsOptions({ appUrl: APP_URL, trustedOrigins: [] });

    expect(options.allowedHeaders).toEqual(
      expect.arrayContaining(['x-captcha-response', 'x-legal-consent']),
    );
    expect(options.exposedHeaders).toContain('Retry-After');
  });
});
