import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  OidcAccountResolver,
  type OAuthTokens,
  type OidcProfile,
  type OidcResolveContext,
} from '@nestjs/authentication';
import { ResolveOAuthAccountUseCase } from '../../application/use-cases/resolve-oauth-account/resolve-oauth-account.use-case';
import { parseOAuthProviderName } from '../../domain/credentials/oauth-provider';
import { OAUTH_ERROR_CODES, oauthRefusalCode } from './oauth-refusal-code';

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
      const code = oauthRefusalCode(error);
      if (code) {
        throw this.refusal(code);
      }
      throw error;
    }
  }

  private refusal(code: string) {
    return new ForbiddenException({ code, message: code });
  }
}
