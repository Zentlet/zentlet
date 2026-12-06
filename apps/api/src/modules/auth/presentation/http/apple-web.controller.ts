import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpException,
  Inject,
  Post,
  Query,
  Redirect,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Public, SignInService } from '@nestjs/authentication';
import appConfig from '../../../../config/app/app.config';
import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { AppleWebLoginService } from '../../application/services/apple-web-login.service';
import {
  AppleLoginStateInvalidError,
  InvalidAppleIdentityError,
} from '../../domain/auth.errors';
import { LEGAL_VERSION } from '../../domain/consent/legal-consent';
import { oauthRefusalCode } from '../../infrastructure/oidc/oauth-refusal-code';
import { RateLimitGuard } from '../guard/rate-limit.guard';
import { RateLimit } from '../guard/rate-limit.types';
import {
  appleCallbackSchema,
  type AppleCallbackBody,
} from './schemas/apple-callback.schema';
import {
  oauthLoginQuerySchema,
  type OAuthLoginQuery,
} from './schemas/oauth-login.schema';

const BROWSER_COOKIE = '__Host-apple_tx';
const BROWSER_COOKIE_MAX_AGE_SECONDS = 600;
const GENERIC_ERROR_CODE = 'oauth_failed';
const MAX_NAME_LENGTH = 100;

type CookieResponse = { setHeader(name: string, value: string): unknown };

function browserCookie(value: string, maxAgeSeconds: number): string {
  return `${BROWSER_COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=None; Max-Age=${maxAgeSeconds}`;
}

function readBrowserSecret(
  cookieHeader: string | undefined,
): string | undefined {
  return cookieHeader
    ?.split(';')
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(`${BROWSER_COOKIE}=`))
    ?.slice(BROWSER_COOKIE.length + 1);
}

function nameFrom(userField: string | undefined): string | undefined {
  if (!userField) {
    return undefined;
  }
  try {
    const { name } = JSON.parse(userField) as {
      name?: { firstName?: unknown; lastName?: unknown };
    };
    const parts = [name?.firstName, name?.lastName].filter(
      (part): part is string => typeof part === 'string',
    );
    return parts.join(' ').trim().slice(0, MAX_NAME_LENGTH) || undefined;
  } catch {
    return undefined;
  }
}

@UseGuards(RateLimitGuard)
@Public()
@Controller('auth/apple')
export class AppleWebController {
  constructor(
    private readonly appleWebLogin: AppleWebLoginService,
    private readonly signInService: SignInService,
    private readonly logger: Logger,
    @Inject(appConfig.KEY)
    private readonly config: ConfigType<typeof appConfig>,
  ) {}

  @RateLimit({ name: 'apple-web-login', limit: 20, windowSeconds: 60 })
  @Get('login')
  @Redirect()
  async login(
    @Query({ schema: oauthLoginQuerySchema }) query: OAuthLoginQuery,
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    if (query.legalConsent && query.legalConsent !== LEGAL_VERSION) {
      throw new BadRequestException({
        code: 'LEGAL_CONSENT_REQUIRED',
        message: 'Legal consent is required',
      });
    }

    const { authorizationUrl, browserSecret } = await this.appleWebLogin.start({
      allowSignUp: query.legalConsent === LEGAL_VERSION,
      redirectTo: query.redirectTo,
    });
    response.setHeader(
      'Set-Cookie',
      browserCookie(browserSecret, BROWSER_COOKIE_MAX_AGE_SECONDS),
    );
    return { url: authorizationUrl };
  }

  @RateLimit({ name: 'apple-web-callback', limit: 20, windowSeconds: 60 })
  @Post('callback')
  @Redirect()
  async callback(
    @Body({ schema: appleCallbackSchema }) body: AppleCallbackBody,
    @Headers('cookie') cookieHeader: string | undefined,
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    response.setHeader('Set-Cookie', browserCookie('', 0));
    if (body.error || !body.code || !body.state) {
      return { url: this.loginErrorUrl(GENERIC_ERROR_CODE) };
    }

    try {
      const { user, redirectTo } = await this.appleWebLogin.finish({
        state: body.state,
        code: body.code,
        browserSecret: readBrowserSecret(cookieHeader),
        name: nameFrom(body.user),
      });
      const issued = await this.signInService.signIn(user.id, {
        method: 'apple',
      });
      if (issued.session.mfa === 'pending') {
        return { url: `${this.config.appUrl}/login?mfa=required` };
      }
      return { url: `${this.config.appUrl}${redirectTo ?? '/'}` };
    } catch (error) {
      return { url: this.loginErrorUrl(this.errorCodeOf(error)) };
    }
  }

  private loginErrorUrl(code: string): string {
    return `${this.config.appUrl}/login?error=${encodeURIComponent(code)}`;
  }

  private errorCodeOf(error: unknown): string {
    const refusalCode = oauthRefusalCode(error);
    if (refusalCode) {
      return refusalCode;
    }
    const isExpected =
      error instanceof AppleLoginStateInvalidError ||
      error instanceof InvalidAppleIdentityError ||
      error instanceof HttpException;
    if (!isExpected) {
      this.logger.error({ err: error }, 'auth.apple_callback_failed');
    }
    return GENERIC_ERROR_CODE;
  }
}
