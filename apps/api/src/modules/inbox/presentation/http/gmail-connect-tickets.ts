import { createHmac } from 'node:crypto';

import { z } from 'zod';

import { secretsMatch } from './secrets-match';

const KEY_LABEL = 'zentlet:gmail-connect-ticket:v1';
const MILLISECONDS_PER_SECOND = 1000;

export type GmailTicketPurpose = 'connect' | 'callback' | 'complete';

const claimsSchema = z.object({
  sub: z.string().min(1),
  purpose: z.enum(['connect', 'callback', 'complete']),
  state: z.string().nullable(),
  code: z.string().nullable(),
  exp: z.number(),
});

export type GmailTicketClaims = z.infer<typeof claimsSchema>;

export type GmailTicketRequest = {
  userId: string;
  purpose: GmailTicketPurpose;
  state: string | null;
  code: string | null;
  ttlSeconds: number;
  now: number;
};

export type GmailTicketExpectation = { purpose: GmailTicketPurpose; state: string | null; now: number };

function parseClaims(payload: string): GmailTicketClaims | null {
  try {
    const parsed = claimsSchema.safeParse(JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export class GmailConnectTickets {
  private readonly key: Buffer;

  constructor(secret: string) {
    this.key = createHmac('sha256', secret).update(KEY_LABEL).digest();
  }

  issue(request: GmailTicketRequest): string {
    const claims: GmailTicketClaims = {
      sub: request.userId,
      purpose: request.purpose,
      state: request.state,
      code: request.code,
      exp: request.now + request.ttlSeconds * MILLISECONDS_PER_SECOND,
    };
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    return `${payload}.${this.sign(payload)}`;
  }

  verify(ticket: string | null | undefined, expected: GmailTicketExpectation): GmailTicketClaims | null {
    const [payload, signature, ...extraParts] = ticket?.split('.') ?? [];
    if (!payload || !signature || extraParts.length > 0 || !secretsMatch(this.sign(payload), signature)) {
      return null;
    }

    const claims = parseClaims(payload);
    const isExpected =
      claims !== null && claims.purpose === expected.purpose && claims.state === expected.state && claims.exp > expected.now;
    return isExpected ? claims : null;
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.key).update(payload).digest('base64url');
  }
}
