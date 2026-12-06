import { Injectable } from '@nestjs/common';
import { AccountRepository } from '../../../domain/account/account.repository';
import {
  EmailNotVerifiedError,
  InvalidCredentialsError,
} from '../../../domain/auth.errors';
import { PasswordHasher } from '../../../domain/credentials/password-hasher';
import { UserRepository } from '../../../../users/domain/user.repository';
import type { SignInWithPasswordInput } from './sign-in-with-password.input';
import type { SignInWithPasswordOutput } from './sign-in-with-password.output';

const CONSTANT_TIME_FALLBACK_HASH = `${'0'.repeat(32)}:${'0'.repeat(128)}`;

@Injectable()
export class SignInWithPasswordUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly accountRepository: AccountRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute(
    input: SignInWithPasswordInput,
  ): Promise<SignInWithPasswordOutput> {
    const user = await this.userRepository.findByEmail(input.email);
    const credential = user
      ? await this.accountRepository.findCredentialByUserId(user.id)
      : null;

    const isValidPassword = await this.passwordHasher.verify(
      credential?.password ?? CONSTANT_TIME_FALLBACK_HASH,
      input.password,
    );
    if (!user || !credential?.password || !isValidPassword) {
      throw new InvalidCredentialsError();
    }

    await this.upgradeOutdatedHash(
      user.id,
      credential.password,
      input.password,
    );

    if (input.requireVerifiedEmail && !user.emailVerified) {
      throw new EmailNotVerifiedError(user);
    }

    return { user };
  }

  private async upgradeOutdatedHash(
    userId: string,
    storedHash: string,
    password: string,
  ): Promise<void> {
    if (!this.passwordHasher.needsRehash(storedHash)) {
      return;
    }
    const upgradedHash = await this.passwordHasher.hash(password);
    await this.accountRepository.upgradeCredentialHash(
      userId,
      storedHash,
      upgradedHash,
    );
  }
}
