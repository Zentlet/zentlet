import { Injectable } from '@nestjs/common';
import { CREDENTIAL_PROVIDER_ID } from '../../../domain/account/account';
import { AccountRepository } from '../../../domain/account/account.repository';
import {
  EmailAlreadyRegisteredError,
  LegalConsentRequiredError,
} from '../../../domain/auth.errors';
import { LEGAL_VERSION } from '../../../domain/legal-consent';
import { PasswordHasher } from '../../../domain/credentials/password-hasher';
import { UserRepository } from '../../../../users/domain/user/user.repository';
import { NewUserOnboardingService } from '../../services/new-user-onboarding.service';
import type { SignUpWithCredentialInput } from './sign-up-with-credential.input';
import type { SignUpWithCredentialOutput } from './sign-up-with-credential.output';

@Injectable()
export class SignUpWithCredentialUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly accountRepository: AccountRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly newUserOnboarding: NewUserOnboardingService,
  ) {}

  async execute(
    input: SignUpWithCredentialInput,
  ): Promise<SignUpWithCredentialOutput> {
    if (input.acceptedLegalVersion !== LEGAL_VERSION)
      throw new LegalConsentRequiredError();

    // An existing user (e.g. created via Apple sign-in) must never get a
    // password attached without proving ownership of the email — otherwise
    // anyone who knows that email can take over the account. Always create a
    // brand-new user for sign-up; deliberate linking is a separate, verified feature.
    const existingUser = await this.userRepository.findByEmail(input.email);
    if (existingUser) {
      // Pay the same password-hashing cost a real sign-up would before
      // rejecting, so this branch does not return measurably faster than a
      // successful one — otherwise response time becomes an enumeration
      // side channel even once the response body is made identical.
      await this.passwordHasher.hash(input.password);
      throw new EmailAlreadyRegisteredError();
    }

    const now = new Date();
    const user = await this.userRepository.create({
      id: crypto.randomUUID(),
      email: input.email,
      name: input.name,
      emailVerified: false,
      image: null,
      createdAt: now,
      updatedAt: now,
    });

    try {
      const passwordHash = await this.passwordHasher.hash(input.password);
      await this.accountRepository.create({
        id: crypto.randomUUID(),
        accountId: user.id,
        providerId: CREDENTIAL_PROVIDER_ID,
        userId: user.id,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });

      await this.newUserOnboarding.onboard(user.id, input.acceptedLegalVersion);
    } catch (error) {
      await this.newUserOnboarding.discard(user.id);
      throw error;
    }

    return { user };
  }
}
