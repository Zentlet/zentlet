import { Injectable } from '@nestjs/common';
import { AppleIdentityVerifier } from '../../../domain/credentials/apple-identity-verifier';
import { ResolveOAuthAccountUseCase } from '../resolve-oauth-account/resolve-oauth-account.use-case';
import type { SignInWithAppleInput } from './sign-in-with-apple.input';
import type { SignInWithAppleOutput } from './sign-in-with-apple.output';

export const APPLE_PROVIDER_ID = 'apple';

@Injectable()
export class SignInWithAppleUseCase {
  constructor(
    private readonly appleIdentityVerifier: AppleIdentityVerifier,
    private readonly resolveOAuthAccount: ResolveOAuthAccountUseCase,
  ) {}

  async execute(input: SignInWithAppleInput): Promise<SignInWithAppleOutput> {
    const identity = await this.appleIdentityVerifier.verify(
      input.identityToken,
      input.rawNonce,
    );

    return this.resolveOAuthAccount.execute({
      provider: APPLE_PROVIDER_ID,
      subject: identity.subject,
      email: identity.email,
      emailVerified: identity.emailVerified,
      name: input.name,
      image: undefined,
      allowSignUp: input.allowSignUp,
    });
  }
}
