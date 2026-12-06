import { Injectable } from '@nestjs/common';
import { CREDENTIAL_PROVIDER_ID } from '../../../domain/account/account';
import { AccountRepository } from '../../../domain/account/account.repository';
import {
  EmailAlreadyRegisteredError,
  LegalConsentRequiredError,
} from '../../../domain/auth.errors';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import { UserRepository } from '../../../../user/domain/user.repository';
import { NodePasswordHasher } from '../../../infrastructure/credentials/node-password-hasher';
import { NewUserOnboardingService } from '../../services/new-user-onboarding.service';
import type { SignUpWithCredentialInput } from './sign-up-with-credential.input';
import type { SignUpWithCredentialOutput } from './sign-up-with-credential.output';

@Injectable()
export class SignUpWithCredentialUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly accountRepository: AccountRepository,
    private readonly passwordHasher: NodePasswordHasher,
    private readonly newUserOnboarding: NewUserOnboardingService,
  ) {}

  async execute(
    input: SignUpWithCredentialInput,
  ): Promise<SignUpWithCredentialOutput> {
    if (input.acceptedLegalVersion !== LEGAL_VERSION) {
      throw new LegalConsentRequiredError();
    }

    await this.rejectIfEmailAlreadyRegistered(input.email, input.password);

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
      await this.newUserOnboarding.discardIncompleteSignUp(user.id);
      throw error;
    }

    return { user };
  }

  private async rejectIfEmailAlreadyRegistered(
    email: string,
    password: string,
  ): Promise<void> {
    const existingUser = await this.userRepository.findByEmail(email);
    if (!existingUser) {
      return;
    }
    await this.hashWithSameCostAsSuccessfulSignUp(password);
    throw new EmailAlreadyRegisteredError();
  }

  private hashWithSameCostAsSuccessfulSignUp(
    password: string,
  ): Promise<string> {
    return this.passwordHasher.hash(password);
  }
}
