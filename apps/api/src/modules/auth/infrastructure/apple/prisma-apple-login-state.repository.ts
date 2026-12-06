import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  AppleLoginStateRepository,
  type AppleLoginState,
} from '../../domain/apple/apple-login-state.repository';
import { keepVerificationBounded } from '../auth-email/verification-sweep';
import { isRecordNotFound } from '../prisma-record-not-found';

const IDENTIFIER = 'auth-apple:login';
const IDENTIFIER_PREFIX = 'auth-apple:';

type StoredValue = Pick<
  AppleLoginState,
  'rawNonce' | 'browserSecretHash' | 'allowSignUp' | 'redirectTo'
>;

@Injectable()
export class PrismaAppleLoginStateRepository extends AppleLoginStateRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async save(loginState: AppleLoginState): Promise<void> {
    const value: StoredValue = {
      rawNonce: loginState.rawNonce,
      browserSecretHash: loginState.browserSecretHash,
      allowSignUp: loginState.allowSignUp,
      redirectTo: loginState.redirectTo,
    };
    const now = new Date();
    await this.prisma.verification.create({
      data: {
        id: loginState.state,
        identifier: IDENTIFIER,
        value: JSON.stringify(value),
        expiresAt: loginState.expiresAt,
        createdAt: now,
        updatedAt: now,
      },
    });
    await keepVerificationBounded(this.prisma, {
      prefix: IDENTIFIER_PREFIX,
      now,
    });
  }

  async consume(state: string): Promise<AppleLoginState | null> {
    try {
      const row = await this.prisma.verification.delete({
        where: { id: state, identifier: IDENTIFIER },
      });
      const value = JSON.parse(row.value) as StoredValue;
      return { state: row.id, ...value, expiresAt: row.expiresAt };
    } catch (error) {
      if (isRecordNotFound(error)) {
        return null;
      }
      throw error;
    }
  }
}
