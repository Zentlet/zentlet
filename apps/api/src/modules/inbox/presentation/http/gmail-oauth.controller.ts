import { Authenticate, CurrentUser } from '@nestjs/authentication';
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  Redirect,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';

import appConfig from '../../../../config/app/app.config';
import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import {
  CompleteGmailConnectUseCase,
  type GmailConnectResult,
} from '../../application/use-cases/complete-gmail-connect/complete-gmail-connect.use-case';
import { StartGmailConnectUseCase } from '../../application/use-cases/start-gmail-connect/start-gmail-connect.use-case';
import { firstQueryValue } from './first-query-value';
import { GmailConnectTickets } from './gmail-connect-tickets';
import { type CompleteGmailConnectBody, completeGmailConnectSchema } from './schemas/complete-gmail-connect.schema';
import { secretsMatch } from './secrets-match';

const STATE_COOKIE = 'gmail_oauth_state';
const NATIVE_COOKIE = 'gmail_oauth_native';
const OAUTH_COOKIE_PATH = '/api/inbox/gmail';
const STATE_COOKIE_MAX_AGE_SECONDS = 600;
const CONNECT_TICKET_TTL_SECONDS = 120;
const GRANT_TTL_SECONDS = 120;
const GRANT_PARAM = 'grant';
const APP_ROUTE = '/admin';
const NATIVE_RETURN_URL = 'zentlet://gmail';
const GMAIL_RESULT_PARAM = 'gmail';
const TEMPORARY_REDIRECT = 307;

type ConnectingClient = 'web' | 'native';
type CookieResponse = { setHeader(name: string, value: string | string[]): unknown };
type RedirectTarget = { url: string; statusCode: number };

function readCookie(cookieHeader: string | undefined, name: string): string | undefined {
  return cookieHeader
    ?.split(';')
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

@Controller('api/inbox/gmail')
@Authenticate({ optional: true })
export class GmailOAuthController {
  private readonly tickets: GmailConnectTickets;

  constructor(
    private readonly startGmailConnect: StartGmailConnectUseCase,
    private readonly completeGmailConnect: CompleteGmailConnectUseCase,
    private readonly logger: Logger,
    @Inject(appConfig.KEY) private readonly config: ConfigType<typeof appConfig>,
  ) {
    this.tickets = new GmailConnectTickets(config.jwtSecret);
  }

  @Post('connect-ticket')
  @HttpCode(HttpStatus.OK)
  connectTicket(@CurrentUser() user: User | null): { ticket: string } {
    if (!user) {
      throw new UnauthorizedException();
    }
    const ticket = this.tickets.issue({
      userId: user.id,
      purpose: 'connect',
      state: null,
      code: null,
      ttlSeconds: CONNECT_TICKET_TTL_SECONDS,
      now: Date.now(),
    });
    return { ticket };
  }

  @Post('connect-complete')
  @HttpCode(HttpStatus.OK)
  async connectComplete(
    @CurrentUser() user: User | null,
    @Body(new UnprocessableEntitySchemaPipe(completeGmailConnectSchema, 'Invalid body')) body: CompleteGmailConnectBody,
  ): Promise<{ result: GmailConnectResult }> {
    if (!user) {
      throw new UnauthorizedException();
    }

    const grant = this.tickets.verify(body.grant, { purpose: 'complete', state: null, now: Date.now() });
    if (!grant || grant.sub !== user.id || !grant.code) {
      return { result: 'error' };
    }

    try {
      return { result: await this.completeGmailConnect.execute(user.id, grant.code) };
    } catch (error) {
      this.logger.error({ err: error, userId: user.id }, 'inbox.gmail_connect_failed');
      return { result: 'error' };
    }
  }

  @Get('connect')
  @Redirect()
  connect(
    @CurrentUser() user: User | null,
    @Query('ticket') ticketParam: unknown,
    @Res({ passthrough: true }) response: CookieResponse,
  ): RedirectTarget {
    const ticket = firstQueryValue(ticketParam);
    if (ticket !== null) {
      return this.connectNative(ticket, response);
    }

    if (!user) {
      return this.redirectWithResult(response, 'error', 'web');
    }

    const authorization = this.startGmailConnect.execute();
    if (!authorization) {
      return this.redirectWithResult(response, 'unavailable', 'web');
    }

    response.setHeader('Set-Cookie', [this.oauthCookie(STATE_COOKIE, authorization.state), this.expiredCookie(NATIVE_COOKIE)]);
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
    const state = firstQueryValue(stateParam);
    const nativeCookie = readCookie(cookieHeader, NATIVE_COOKIE);
    const client: ConnectingClient = nativeCookie ? 'native' : 'web';

    const stateMatchesThisBrowser = secretsMatch(readCookie(cookieHeader, STATE_COOKIE), state);
    if (!stateMatchesThisBrowser) {
      return this.redirectWithResult(response, 'error', client);
    }

    const code = firstQueryValue(codeParam);
    if (!code) {
      const userDeniedConsent = firstQueryValue(errorParam) === 'access_denied';
      return this.redirectWithResult(response, userDeniedConsent ? 'cancelled' : 'error', client);
    }

    if (client === 'native') {
      return this.handBackToApp(nativeCookie, state, code, response);
    }

    if (!user) {
      return this.redirectWithResult(response, 'error', client);
    }

    try {
      const result = await this.completeGmailConnect.execute(user.id, code);
      return this.redirectWithResult(response, result, client);
    } catch (error) {
      this.logger.error({ err: error, userId: user.id }, 'inbox.gmail_connect_failed');
      return this.redirectWithResult(response, 'error', client);
    }
  }

  private handBackToApp(nativeCookie: string | undefined, state: string | null, code: string, response: CookieResponse): RedirectTarget {
    const now = Date.now();
    const callback = this.tickets.verify(nativeCookie, { purpose: 'callback', state, now });
    if (!callback) {
      return this.redirectWithResult(response, 'error', 'native');
    }

    const grant = this.tickets.issue({
      userId: callback.sub,
      purpose: 'complete',
      state: null,
      code,
      ttlSeconds: GRANT_TTL_SECONDS,
      now,
    });
    const target = new URL(NATIVE_RETURN_URL);
    target.searchParams.set(GRANT_PARAM, grant);
    response.setHeader('Set-Cookie', [this.expiredCookie(STATE_COOKIE), this.expiredCookie(NATIVE_COOKIE)]);
    return { url: target.toString(), statusCode: TEMPORARY_REDIRECT };
  }

  private connectNative(ticket: string, response: CookieResponse): RedirectTarget {
    const now = Date.now();
    const connectTicket = this.tickets.verify(ticket, { purpose: 'connect', state: null, now });
    if (!connectTicket) {
      return this.redirectWithResult(response, 'error', 'native');
    }

    const authorization = this.startGmailConnect.execute();
    if (!authorization) {
      return this.redirectWithResult(response, 'unavailable', 'native');
    }

    const callbackTicket = this.tickets.issue({
      userId: connectTicket.sub,
      purpose: 'callback',
      state: authorization.state,
      code: null,
      ttlSeconds: STATE_COOKIE_MAX_AGE_SECONDS,
      now,
    });
    response.setHeader('Set-Cookie', [
      this.oauthCookie(STATE_COOKIE, authorization.state),
      this.oauthCookie(NATIVE_COOKIE, callbackTicket),
    ]);
    return { url: authorization.url, statusCode: TEMPORARY_REDIRECT };
  }

  private redirectWithResult(response: CookieResponse, result: GmailConnectResult, client: ConnectingClient): RedirectTarget {
    const target = client === 'native' ? new URL(NATIVE_RETURN_URL) : new URL(APP_ROUTE, this.config.appUrl);
    target.searchParams.set(GMAIL_RESULT_PARAM, result);
    const expiredCookies =
      client === 'native' ? [this.expiredCookie(STATE_COOKIE), this.expiredCookie(NATIVE_COOKIE)] : this.expiredCookie(STATE_COOKIE);
    response.setHeader('Set-Cookie', expiredCookies);
    return { url: target.toString(), statusCode: TEMPORARY_REDIRECT };
  }

  private oauthCookie(name: string, value: string): string {
    const attributes = [
      `${name}=${value}`,
      `Path=${OAUTH_COOKIE_PATH}`,
      `Max-Age=${STATE_COOKIE_MAX_AGE_SECONDS}`,
      'HttpOnly',
      'SameSite=Lax',
    ];
    if (this.config.nodeEnv === 'production') {
      attributes.push('Secure');
    }
    return attributes.join('; ');
  }

  private expiredCookie(name: string): string {
    return `${name}=; Path=${OAUTH_COOKIE_PATH}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  }
}
