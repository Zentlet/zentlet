import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type EmailTokenPurpose,
  type EmailTokenRecord,
  type EmailTokenStore,
} from '@nestjs/authentication';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { keepVerificationBounded } from './verification-sweep';

const IDENTIFIER_PREFIX = 'auth-token';
const RECORD_NOT_FOUND = 'P2025';

type StoredValue = { email: string; fingerprint?: string };

const identifierPrefixFor = (purpose: EmailTokenPurpose) =>
  `${IDENTIFIER_PREFIX}:${purpose}:`;
const identifierFor = (purpose: EmailTokenPurpose, userId: string) =>
  `${identifierPrefixFor(purpose)}${userId}`;

function purposeOf(identifier: string): EmailTokenPurpose {
  return identifier
    .slice(IDENTIFIER_PREFIX.length + 1)
    .split(':', 1)[0] as EmailTokenPurpose;
}

function userIdOf(identifier: string): string {
  return identifier.slice(identifierPrefixFor(purposeOf(identifier)).length);
}

// Stored in better-auth's `verification` table: `id` is the SHA-256 of the token, `identifier`
// is `auth-token:<purpose>:<userId>` and `value` is the JSON of the address and fingerprint.
@Injectable()
export class PrismaEmailTokenRepository implements EmailTokenStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ emailTokens: this });
  }

  async saveEmailToken(record: EmailTokenRecord): Promise<void> {
    const value: StoredValue = {
      email: record.email,
      fingerprint: record.fingerprint,
    };
    await this.prisma.verification.create({
      data: {
        id: record.id,
        identifier: identifierFor(record.purpose, record.userId),
        value: JSON.stringify(value),
        expiresAt: record.expiresAt,
        createdAt: record.createdAt,
        updatedAt: record.createdAt,
      },
    });
    await keepVerificationBounded(this.prisma, {
      prefix: `${IDENTIFIER_PREFIX}:`,
      now: record.createdAt,
    });
  }

  async consumeEmailToken(
    id: string,
    purpose: EmailTokenPurpose,
  ): Promise<EmailTokenRecord | undefined> {
    try {
      const row = await this.prisma.verification.delete({
        where: { id, identifier: { startsWith: identifierPrefixFor(purpose) } },
      });
      const value = JSON.parse(row.value) as StoredValue;
      return {
        id: row.id,
        purpose,
        userId: userIdOf(row.identifier),
        email: value.email,
        ...(value.fingerprint ? { fingerprint: value.fingerprint } : {}),
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
      };
    } catch (error) {
      if ((error as { code?: string }).code === RECORD_NOT_FOUND) {
        return undefined;
      }
      throw error;
    }
  }

  async deleteUserEmailTokens(
    userId: string,
    purpose: EmailTokenPurpose,
  ): Promise<void> {
    await this.prisma.verification.deleteMany({
      where: { identifier: identifierFor(purpose, userId) },
    });
  }
}
