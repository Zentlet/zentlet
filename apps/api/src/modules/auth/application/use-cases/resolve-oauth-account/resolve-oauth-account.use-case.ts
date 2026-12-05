import { Injectable } from '@nestjs/common';
import { AccountRepository } from '../../../domain/account/account.repository';
import {
  OAuthEmailNotVerifiedError,
  OAuthLinkRequiresVerifiedEmailError,
  OAuthSignUpDisabledError,
} from '../../../domain/auth.errors';
import type { User } from '../../../../users/domain/user/user';
import { UserRepository } from '../../../../users/domain/user/user.repository';
import { LEGAL_VERSION } from '../../../domain/legal-consent';
import { NewUserOnboardingService } from '../../services/new-user-onboarding.service';
import type { ResolveOAuthAccountInput } from './resolve-oauth-account.input';
import type { ResolveOAuthAccountOutput } from './resolve-oauth-account.output';

@Injectable()
export class ResolveOAuthAccountUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly accountRepository: AccountRepository,
    private readonly newUserOnboarding: NewUserOnboardingService,
  ) {}

  async execute(
    input: ResolveOAuthAccountInput,
  ): Promise<ResolveOAuthAccountOutput> {
    const linked = await this.accountRepository.findByProvider(
      input.provider,
      input.subject,
    );
    if (linked) {
      const user = await this.userRepository.findById(linked.userId);
      if (user) {
        return { user };
      }
    }

    if (!input.email || !input.emailVerified) {
      throw new OAuthEmailNotVerifiedError();
    }
    const email = input.email.toLowerCase();

    const existing = await this.userRepository.findByEmail(email);
    if (existing) {
      if (!existing.emailVerified) {
        throw new OAuthLinkRequiresVerifiedEmailError();
      }
      await this.linkIdentity(existing.id, input);
      return { user: existing };
    }

    if (!input.allowSignUp) {
      throw new OAuthSignUpDisabledError();
    }

    return this.signUp(email, input);
  }

  private async signUp(
    email: string,
    input: ResolveOAuthAccountInput,
  ): Promise<ResolveOAuthAccountOutput> {
    let user: User;
    try {
      user = await this.createUser(email, input);
    } catch (error) {
      return this.resolveLostSignUpRace(email, error, input);
    }

    try {
      await this.linkIdentity(user.id, input);
      await this.onboardWithAlreadyAssertedConsent(user.id);
    } catch (error) {
      await this.newUserOnboarding.discardIncompleteSignUp(user.id);
      throw error;
    }
    return { user };
  }

  private async resolveLostSignUpRace(
    email: string,
    error: unknown,
    input: ResolveOAuthAccountInput,
  ): Promise<ResolveOAuthAccountOutput> {
    const raceWinner = await this.userRepository.findByEmail(email);
    if (!raceWinner) {
      throw error;
    }
    return this.execute({ ...input, allowSignUp: false });
  }

  private onboardWithAlreadyAssertedConsent(userId: string): Promise<void> {
    return this.newUserOnboarding.onboard(userId, LEGAL_VERSION);
  }

  private createUser(
    email: string,
    input: ResolveOAuthAccountInput,
  ): Promise<User> {
    const now = new Date();
    return this.userRepository.create({
      id: crypto.randomUUID(),
      email,
      name: input.name?.trim() || email.split('@')[0],
      emailVerified: true,
      image: input.image ?? null,
      createdAt: now,
      updatedAt: now,
    });
  }

  private async linkIdentity(
    userId: string,
    input: ResolveOAuthAccountInput,
  ): Promise<void> {
    const now = new Date();
    await this.accountRepository.create({
      id: crypto.randomUUID(),
      accountId: input.subject,
      providerId: input.provider,
      userId,
      password: null,
      createdAt: now,
      updatedAt: now,
    });
  }
}
