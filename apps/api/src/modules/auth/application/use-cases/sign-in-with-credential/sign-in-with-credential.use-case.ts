import { Injectable } from '@nestjs/common';
import { AccountRepository } from '../../../domain/account/account.repository';
import {
  EmailNotVerifiedError,
  InvalidCredentialsError,
} from '../../../domain/auth.errors';
import { UserRepository } from '../../../../user/domain/user.repository';
import { NodePasswordHasher } from '../../../infrastructure/credentials/node-password-hasher';
import type { SignInWithCredentialInput } from './sign-in-with-credential.input';
import type { SignInWithCredentialOutput } from './sign-in-with-credential.output';

const CONSTANT_TIME_FALLBACK_HASH = `${'0'.repeat(32)}:${'0'.repeat(128)}`;

@Injectable()
export class SignInWithCredentialUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly accountRepository: AccountRepository,
    private readonly passwordHasher: NodePasswordHasher,
  ) {}

  async execute(
    input: SignInWithCredentialInput,
  ): Promise<SignInWithCredentialOutput> {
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
