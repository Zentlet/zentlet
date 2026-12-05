import { Injectable } from '@nestjs/common';
import { CancelSubscriptionUseCase } from '../../../../billing/application/use-cases/cancel-subscription/cancel-subscription.use-case';
import { HandOverTransactionListsUseCase } from '../../../../transaction/application/use-cases/hand-over-transaction-lists/hand-over-transaction-lists.use-case';
import { AccountRepository } from '../../../domain/account/account.repository';
import {
  InvalidPasswordError,
  SessionNotFreshError,
} from '../../../domain/auth.errors';
import { PasswordHasher } from '../../../domain/credentials/password-hasher';
import { UserRepository } from '../../../domain/user/user.repository';
import type { DeleteAccountInput } from './delete-account.input';

const FRESH_SESSION_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class DeleteAccountUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly accountRepository: AccountRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly cancelSubscription: CancelSubscriptionUseCase,
    private readonly handOverLists: HandOverTransactionListsUseCase,
  ) {}

  async execute(input: DeleteAccountInput): Promise<void> {
    await this.confirmOwnership(input);

    // Cancelling comes first and is not swallowed: an account that is gone but keeps charging is worse
    // than an account that could not be deleted yet.
    await this.cancelSubscription.execute(input.userId, 'system');
    await this.handOverLists.execute(input.userId);
    await this.userRepository.delete(input.userId);
  }

  // With a password, it is asked for again; without one (Google, GitHub or Apple only), the session
  // must be recent, since a stolen old session should not be enough to erase the account.
  private async confirmOwnership(input: DeleteAccountInput): Promise<void> {
    const credential = await this.accountRepository.findCredentialByUserId(
      input.userId,
    );
    if (credential?.password) {
      const matches =
        input.password !== undefined &&
        (await this.passwordHasher.verify(credential.password, input.password));
      if (!matches) throw new InvalidPasswordError();
      return;
    }

    const sessionAge = Date.now() - input.sessionCreatedAt.getTime();
    if (sessionAge > FRESH_SESSION_MS) throw new SessionNotFreshError();
  }
}
