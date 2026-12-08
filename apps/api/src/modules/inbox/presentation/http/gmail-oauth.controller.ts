import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Controller, Get, Headers, Inject, Query, Redirect, Res } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';

import appConfig from '../../../../config/app/app.config';
import { Logger } from '../../../../shared/infrastructure/logger/logger';
import type { User } from '../../../user/domain/user';
import {
  CompleteGmailConnectUseCase,
  type GmailConnectResult,
} from '../../application/use-cases/complete-gmail-connect/complete-gmail-connect.use-case';
import { StartGmailConnectUseCase } from '../../application/use-cases/start-gmail-connect/start-gmail-connect.use-case';
import { firstQueryValue } from './first-query-value';
import { secretsMatch } from './secrets-match';

const STATE_COOKIE = 'gmail_oauth_state';
const STATE_COOKIE_PATH = '/api/inbox/gmail';
const STATE_COOKIE_MAX_AGE_SECONDS = 600;
const APP_ROUTE = '/admin';
const GMAIL_RESULT_PARAM = 'gmail';
const TEMPORARY_REDIRECT = 307;

type CookieResponse = { setHeader(name: string, value: string): unknown };
type RedirectTarget = { url: string; statusCode: number };

function readStateCookie(cookieHeader: string | undefined): string | undefined {
  return cookieHeader
    ?.split(';')
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(`${STATE_COOKIE}=`))
    ?.slice(STATE_COOKIE.length + 1);
}

@Controller('api/inbox/gmail')
@Authenticate({ optional: true })
export class GmailOAuthController {
  constructor(
    private readonly startGmailConnect: StartGmailConnectUseCase,
    private readonly completeGmailConnect: CompleteGmailConnectUseCase,
    private readonly logger: Logger,
    @Inject(appConfig.KEY) private readonly config: ConfigType<typeof appConfig>,
  ) {}

  @Get('connect')
  @Redirect()
  connect(@CurrentUser() user: User | null, @Res({ passthrough: true }) response: CookieResponse): RedirectTarget {
    if (!user) {
      return this.redirectWithResult(response, 'error');
    }

    const authorization = this.startGmailConnect.execute();
    if (!authorization) {
      return this.redirectWithResult(response, 'unavailable');
    }

    response.setHeader('Set-Cookie', this.stateCookie(authorization.state));
    return { url: authorization.url, statusCode: TEMPORARY_REDIRECT };
  }

  @Get('callback')
  @Redirect()
  async callback(
    @CurrentUser() user: User | null,
    @Query('state') stateParam: unknown,
    @Query('code') codeParam: unknown,
    @Query('error') errorParam: unknown,
    @Headers('cookie') cookieHeader: string | undefined,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<RedirectTarget> {
    const stateMatchesThisBrowser = secretsMatch(readStateCookie(cookieHeader), firstQueryValue(stateParam));
    if (!stateMatchesThisBrowser) {
      return this.redirectWithResult(response, 'error');
    }

    const code = firstQueryValue(codeParam);
    if (!code) {
      const userDeniedConsent = firstQueryValue(errorParam) === 'access_denied';
      return this.redirectWithResult(response, userDeniedConsent ? 'cancelled' : 'error');
    }

    if (!user) {
      return this.redirectWithResult(response, 'error');
    }

    try {
      const result = await this.completeGmailConnect.execute(user.id, code);
      return this.redirectWithResult(response, result);
    } catch (error) {
      this.logger.error({ err: error, userId: user.id }, 'inbox.gmail_connect_failed');
      return this.redirectWithResult(response, 'error');
    }
  }

  private redirectWithResult(response: CookieResponse, result: GmailConnectResult): RedirectTarget {
    const target = new URL(APP_ROUTE, this.config.appUrl);
    target.searchParams.set(GMAIL_RESULT_PARAM, result);
    response.setHeader('Set-Cookie', this.expiredStateCookie());
    return { url: target.toString(), statusCode: TEMPORARY_REDIRECT };
  }

  private stateCookie(state: string): string {
    const attributes = [
      `${STATE_COOKIE}=${state}`,
      `Path=${STATE_COOKIE_PATH}`,
      `Max-Age=${STATE_COOKIE_MAX_AGE_SECONDS}`,
      'HttpOnly',
      'SameSite=Lax',
    ];
    if (this.config.nodeEnv === 'production') {
      attributes.push('Secure');
    }
    return attributes.join('; ');
  }

  private expiredStateCookie(): string {
    return `${STATE_COOKIE}=; Path=${STATE_COOKIE_PATH}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  }
}
