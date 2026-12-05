import { Injectable } from '@nestjs/common';
import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { EnsurePrivateTransactionListUseCase } from '../../../transaction/application/use-cases/ensure-private-transaction-list/ensure-private-transaction-list.use-case';
import { UserRepository } from '../../../users/domain/user/user.repository';
import { LegalConsentRepository } from '../../domain/consent/legal-consent.repository';

@Injectable()
export class NewUserOnboardingService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly legalConsentRepository: LegalConsentRepository,
    private readonly ensurePrivateList: EnsurePrivateTransactionListUseCase,
    private readonly logger: Logger,
  ) {}

  async onboard(userId: string, acceptedLegalVersion: string): Promise<void> {
    await this.recordConsentOrDiscardAccount(userId, acceptedLegalVersion);
    await this.createPrivateListBestEffort(userId);
  }

  private async recordConsentOrDiscardAccount(
    userId: string,
    acceptedLegalVersion: string,
  ): Promise<void> {
    try {
      await this.legalConsentRepository.recordIdempotently(
        userId,
        acceptedLegalVersion,
      );
    } catch (error) {
      await this.discardIncompleteSignUp(userId);
      throw error;
    }
  }

  private async createPrivateListBestEffort(userId: string): Promise<void> {
    await this.ensurePrivateList
      .execute(userId)
      .catch((error: unknown) =>
        this.logger.error({ err: error, userId }, 'list.private_create_failed'),
      );
  }

  async discardIncompleteSignUp(userId: string): Promise<void> {
    await this.userRepository
      .delete(userId)
      .catch((error: unknown) =>
        this.logger.error({ err: error, userId }, 'sign_up.discard_failed'),
      );
  }
}
