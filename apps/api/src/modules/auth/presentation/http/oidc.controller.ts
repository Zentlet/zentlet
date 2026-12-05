import {
  BadRequestException,
  Controller,
  Get,
  HttpException,
  Inject,
  Param,
  Query,
  Redirect,
  UseGuards,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { OidcService, Public } from '@nestjs/authentication';
import appConfig from '../../../../config/app/app.config';
import { LEGAL_VERSION } from '../../domain/legal-consent';
import { parseOAuthProviderName } from '../../domain/credentials/oauth-provider';
import { RateLimitGuard } from '../guard/rate-limit.guard';
import { RateLimit } from '../guard/rate-limit.types';
import {
  oauthLoginQuerySchema,
  type OAuthLoginQuery,
} from './schemas/oauth-login.schema';

const GENERIC_ERROR_CODE = 'oauth_failed';
const NOT_FOUND = 404;

@UseGuards(RateLimitGuard)
@Public()
@Controller('auth/oidc')
export class OidcController {
  constructor(
    private readonly oidcService: OidcService,
    @Inject(appConfig.KEY)
    private readonly config: ConfigType<typeof appConfig>,
  ) {}

  @RateLimit({ name: 'oidc-login', limit: 20, windowSeconds: 60 })
  @Get(':provider/login')
  @Redirect()
  login(
    @Param('provider') provider: string,
    @Query({ schema: oauthLoginQuerySchema }) query: OAuthLoginQuery,
  ) {
    const { allowSignUp } = parseOAuthProviderName(provider);
    if (allowSignUp && query.legalConsent !== LEGAL_VERSION) {
      throw new BadRequestException({
        code: 'LEGAL_CONSENT_REQUIRED',
        message: 'Legal consent is required',
      });
    }
    return this.oidcService.start(provider, { redirectTo: query.redirectTo });
  }

  @Get(':provider/callback')
  @Redirect()
  async callback(
    @Param('provider') provider: string,
    @Query() query: Record<string, string>,
  ) {
    try {
      const { url } = await this.oidcService.finish(provider, query);
      return { url: this.absolute(url) };
    } catch (error) {
      if (!(error instanceof HttpException) || error.getStatus() === NOT_FOUND)
        throw error;
      return {
        url: `${this.config.appUrl}/login?error=${encodeURIComponent(this.errorCodeOf(error))}`,
      };
    }
  }

  private absolute(url: string): string {
    return url.startsWith('/') ? `${this.config.appUrl}${url}` : url;
  }

  private errorCodeOf(error: HttpException): string {
    const response = error.getResponse();
    const code =
      typeof response === 'object'
        ? (response as { code?: unknown }).code
        : undefined;
    return typeof code === 'string' ? code : GENERIC_ERROR_CODE;
  }
}
