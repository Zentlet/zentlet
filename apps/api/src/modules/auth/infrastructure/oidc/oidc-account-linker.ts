import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  OidcAccountResolver,
  type OAuthTokens,
  type OidcProfile,
  type OidcResolveContext,
} from '@nestjs/authentication';
import { ResolveOAuthAccountUseCase } from '../../application/use-cases/resolve-oauth-account/resolve-oauth-account.use-case';
import {
  OAuthEmailNotVerifiedError,
  OAuthLinkRequiresVerifiedEmailError,
  OAuthSignUpDisabledError,
} from '../../domain/auth.errors';
import { parseOAuthProviderName } from '../../domain/credentials/oauth-provider';

export const OAUTH_ERROR_CODES = {
  signUpDisabled: 'signup_disabled',
  accountNotLinked: 'account_not_linked',
  emailNotVerified: 'email_not_verified',
  linkNotSupported: 'link_not_supported',
} as const;

@Injectable()
export class OidcAccountLinker extends OidcAccountResolver {
  constructor(
    private readonly resolveOAuthAccount: ResolveOAuthAccountUseCase,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('oidc', this);
  }

  async resolveUser(
    profile: OidcProfile,
    _tokens: OAuthTokens,
    context: OidcResolveContext,
  ) {
    if (context.linkTo) {
      throw this.refusal(OAUTH_ERROR_CODES.linkNotSupported);
    }

    const { provider, allowSignUp } = parseOAuthProviderName(profile.provider);
    try {
      const { user } = await this.resolveOAuthAccount.execute({
        provider,
        subject: profile.subject,
        email: profile.email,
        emailVerified: profile.emailVerified,
        name: profile.name,
        image: profile.picture,
        allowSignUp,
      });
      return user;
    } catch (error) {
      if (error instanceof OAuthSignUpDisabledError) {
        throw this.refusal(OAUTH_ERROR_CODES.signUpDisabled);
      }
      if (error instanceof OAuthLinkRequiresVerifiedEmailError) {
        throw this.refusal(OAUTH_ERROR_CODES.accountNotLinked);
      }
      if (error instanceof OAuthEmailNotVerifiedError) {
        throw this.refusal(OAUTH_ERROR_CODES.emailNotVerified);
      }
      throw error;
    }
  }

  private refusal(code: string) {
    return new ForbiddenException({ code, message: code });
  }
}
