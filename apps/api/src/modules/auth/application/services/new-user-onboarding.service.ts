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

  /**
   * Sensitive financial data may only be kept for an account whose acceptance of the legal texts is
   * on record, so a failure to record it removes the account that was just created. The private list
   * is a convenience (it is created on first use anyway), so its failure is only logged.
   */
  async onboard(userId: string, acceptedLegalVersion: string): Promise<void> {
    try {
      await this.legalConsentRepository.record(userId, acceptedLegalVersion);
    } catch (error) {
      await this.discard(userId);
      throw error;
    }

    await this.ensurePrivateList
      .execute(userId)
      .catch((error: unknown) =>
        this.logger.error({ err: error, userId }, 'list.private_create_failed'),
      );
  }

  /** Removes an account whose sign-up could not be completed, so its email is not left blocked. */
  async discard(userId: string): Promise<void> {
    await this.userRepository
      .delete(userId)
      .catch((error: unknown) =>
        this.logger.error({ err: error, userId }, 'sign_up.discard_failed'),
      );
  }
}
