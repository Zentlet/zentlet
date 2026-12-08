import type { JwtClaims, SessionRecord } from '@nestjs/authentication';

export type AuthenticatedSession = SessionRecord | JwtClaims;

const MS_PER_SECOND = 1000;

function isCookieSession(session: AuthenticatedSession): session is SessionRecord {
  return 'userId' in session && session.expiresAt instanceof Date;
}

function claimDate(seconds: unknown): Date {
  return typeof seconds === 'number' ? new Date(seconds * MS_PER_SECOND) : new Date(0);
}

export function sessionExpiresAt(session: AuthenticatedSession): Date {
  return isCookieSession(session) ? session.expiresAt : claimDate(session.exp);
}

export function sessionSignedInAt(session: AuthenticatedSession): Date {
  return isCookieSession(session) ? session.createdAt : claimDate(session.auth_time);
}

export function signInClaims(amr: string[]): Record<string, unknown> {
  return { amr, auth_time: Math.floor(Date.now() / MS_PER_SECOND) };
}
