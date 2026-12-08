import { createHmac, timingSafeEqual } from 'node:crypto';

const SIGNATURE_PREFIX = 'sha256=';

export function verifyWebhookSignature(rawBody: Buffer | string, signatureHeader: string | null, appSecret: string): boolean {
  if (!signatureHeader?.startsWith(SIGNATURE_PREFIX) || !appSecret) {
    return false;
  }

  const expectedHex = createHmac('sha256', appSecret).update(rawBody).digest('hex');
  return constantTimeEquals(`${SIGNATURE_PREFIX}${expectedHex}`, signatureHeader);
}

export function matchesVerifyToken(givenToken: string | null, verifyToken: string): boolean {
  if (givenToken === null || !verifyToken) {
    return false;
  }

  return constantTimeEquals(verifyToken, givenToken);
}

function constantTimeEquals(expected: string, given: string): boolean {
  const expectedBytes = Buffer.from(expected);
  const givenBytes = Buffer.from(given);
  return givenBytes.length === expectedBytes.length && timingSafeEqual(givenBytes, expectedBytes);
}
