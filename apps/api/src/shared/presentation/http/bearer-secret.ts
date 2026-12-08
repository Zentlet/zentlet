import { timingSafeEqual } from 'node:crypto';

export function hasBearerSecret(authorizationHeader: string | undefined, secret: string | undefined): boolean {
  if (!secret || !authorizationHeader) {
    return false;
  }
  const given = Buffer.from(authorizationHeader);
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
