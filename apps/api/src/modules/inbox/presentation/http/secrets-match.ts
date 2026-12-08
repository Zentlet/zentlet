import { timingSafeEqual } from 'node:crypto';

export function secretsMatch(expected: string | null | undefined, given: string | null | undefined): boolean {
  if (!expected || !given) {
    return false;
  }
  const expectedBytes = Buffer.from(expected);
  const givenBytes = Buffer.from(given);
  return expectedBytes.length === givenBytes.length && timingSafeEqual(expectedBytes, givenBytes);
}
