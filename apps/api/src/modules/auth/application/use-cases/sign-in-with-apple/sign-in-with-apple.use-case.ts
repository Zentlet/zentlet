import { Injectable } from '@nestjs/common';
import { AccountRepository } from '../../../domain/account/account.repository';
import { AppleIdentityVerifier } from '../../../domain/credentials/apple-identity-verifier';
import { SessionRepository } from '../../../domain/session/session.repository';
import { UserRepository } from '../../../../users/domain/user/user.repository';
import { sessionExpiryFrom } from '../../../domain/session/session-ttl';
import { LEGAL_VERSION } from '../../../domain/legal-consent';
import { NewUserOnboardingService } from '../../services/new-user-onboarding.service';
import type { SignInWithAppleInput } from './sign-in-with-apple.input';
import type { SignInWithAppleOutput } from './sign-in-with-apple.output';

const APPLE_PROVIDER_ID = 'apple';

@Injectable()
export class SignInWithAppleUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly accountRepository: AccountRepository,
    private readonly sessionRepository: SessionRepository,
    private readonly appleIdentityVerifier: AppleIdentityVerifier,
    private readonly newUserOnboarding: NewUserOnboardingService,
  ) {}

  async execute(input: SignInWithAppleInput): Promise<SignInWithAppleOutput> {
    const identity = await this.appleIdentityVerifier.verify(
      input.identityToken,
    );

    const existingAccount = await this.accountRepository.findByProvider(
      APPLE_PROVIDER_ID,
      identity.subject,
    );
    const now = new Date();

    const user = existingAccount
      ? await this.userRepository.findById(existingAccount.userId)
      : await this.createAppleUser(identity.subject, identity.email, now);

    if (!user)
      throw new Error('Apple account references a user that no longer exists');

    if (!existingAccount) {
      try {
        await this.accountRepository.create({
          id: crypto.randomUUID(),
          accountId: identity.subject,
          providerId: APPLE_PROVIDER_ID,
          userId: user.id,
          password: null,
          createdAt: now,
          updatedAt: now,
        });
        // The app asks for acceptance before offering Apple sign-in: record the texts in force.
        await this.newUserOnboarding.onboard(user.id, LEGAL_VERSION);
      } catch (error) {
        await this.newUserOnboarding.discard(user.id);
        throw error;
      }
    }

    const session = await this.sessionRepository.create({
      id: crypto.randomUUID(),
      token: crypto.randomUUID(),
      userId: user.id,
      expiresAt: sessionExpiryFrom(now),
      createdAt: now,
      ipAddress: null,
      userAgent: null,
    });

    return { user, session };
  }

  // Apple only sends `email` on the very first authorization for this app; a
  // returning user whose email we never captured still needs a usable name.
  private async createAppleUser(
    subject: string,
    email: string | null,
    now: Date,
  ) {
    return this.userRepository.create({
      id: crypto.randomUUID(),
      email: email ?? `${subject}@appleid.privaterelay.invalid`,
      name: email ?? 'Apple User',
      emailVerified: email !== null,
      image: null,
      createdAt: now,
      updatedAt: now,
    });
  }
}
