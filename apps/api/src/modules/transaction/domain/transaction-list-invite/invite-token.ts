import { createHash, randomBytes } from 'node:crypto';

const TOKEN_BYTES = 24;

// Only the hash is ever persisted — the plaintext token is returned once, to
// the inviter, and never stored, so a leaked database can't be replayed as an invite.
export function generateInviteToken(): { token: string; hash: string } {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  return { token, hash: hashInviteToken(token) };
}

export function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
