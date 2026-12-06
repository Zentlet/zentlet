import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type OidcStateStore,
  type OidcTransaction,
} from '@nestjs/authentication';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { keepVerificationBounded } from '../auth-email/verification-sweep';

const IDENTIFIER_PREFIX = 'auth-oidc:';
const RECORD_NOT_FOUND = 'P2025';

type StoredValue = Pick<
  OidcTransaction,
  'nonce' | 'codeVerifier' | 'redirectTo' | 'link'
>;

// Stored in better-auth's `verification` table: `id` is the `state`, `identifier` is `auth-oidc:<provider>`
// and `value` is the JSON of the rest of the transaction.
@Injectable()
export class PrismaOidcStateRepository implements OidcStateStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ oidcStates: this });
  }

  async saveOidcState(transaction: OidcTransaction): Promise<void> {
    const value: StoredValue = {
      nonce: transaction.nonce,
      codeVerifier: transaction.codeVerifier,
      redirectTo: transaction.redirectTo,
      link: transaction.link,
    };
    await this.prisma.verification.create({
      data: {
        id: transaction.state,
        identifier: `${IDENTIFIER_PREFIX}${transaction.provider}`,
        value: JSON.stringify(value),
        expiresAt: transaction.expiresAt,
        createdAt: transaction.createdAt,
        updatedAt: transaction.createdAt,
      },
    });
    await keepVerificationBounded(this.prisma, {
      prefix: IDENTIFIER_PREFIX,
      now: transaction.createdAt,
    });
  }

  async consumeOidcState(state: string): Promise<OidcTransaction | undefined> {
    try {
      const row = await this.prisma.verification.delete({
        where: { id: state, identifier: { startsWith: IDENTIFIER_PREFIX } },
      });
      const value = JSON.parse(row.value) as StoredValue;
      return {
        state: row.id,
        provider: row.identifier.slice(IDENTIFIER_PREFIX.length),
        codeVerifier: value.codeVerifier,
        ...(value.nonce ? { nonce: value.nonce } : {}),
        ...(value.redirectTo ? { redirectTo: value.redirectTo } : {}),
        ...(value.link ? { link: value.link } : {}),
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
}
