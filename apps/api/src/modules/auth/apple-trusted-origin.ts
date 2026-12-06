export const APPLE_ORIGIN = 'https://appleid.apple.com';

export function withAppleOrigin(
  trustedOrigins: string[],
  appleWebEnabled: boolean,
): string[] {
  return appleWebEnabled ? [...trustedOrigins, APPLE_ORIGIN] : trustedOrigins;
}
