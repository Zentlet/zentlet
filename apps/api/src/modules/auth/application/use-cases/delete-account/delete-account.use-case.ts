import { Injectable } from '@nestjs/common';
import { DeleteUserUseCase } from '../../../../users/application/use-cases/delete-user/delete-user.use-case';
import { AccountRepository } from '../../../domain/account/account.repository';
import {
  InvalidPasswordError,
  SessionNotFreshError,
} from '../../../domain/auth.errors';
import { PasswordHasher } from '../../../domain/credentials/password-hasher';
import type { DeleteAccountInput } from './delete-account.input';

const FRESH_SESSION_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class DeleteAccountUseCase {
  constructor(
    private readonly accountRepository: AccountRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly deleteUser: DeleteUserUseCase,
  ) {}

  async execute(input: DeleteAccountInput): Promise<void> {
    await this.confirmOwnership(input);
    await this.deleteUser.execute(input.userId);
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
