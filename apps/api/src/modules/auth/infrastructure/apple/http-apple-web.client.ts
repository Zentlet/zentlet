import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { importPKCS8, SignJWT, type CryptoKey } from 'jose';
import appConfig from '../../../../config/app/app.config';
import appleConfig from '../../../../config/apple/apple.config';
import {
  AppleWebClient,
  type AppleAuthorizationRequest,
} from '../../domain/apple/apple-web.client';
import { APPLE_ISSUER } from './apple-issuer';

const AUTHORIZATION_ENDPOINT = `${APPLE_ISSUER}/auth/authorize`;
const TOKEN_ENDPOINT = `${APPLE_ISSUER}/auth/token`;
const CLIENT_SECRET_TTL_SECONDS = 300;
const REQUEST_TIMEOUT_MS = 5000;

@Injectable()
export class HttpAppleWebClient extends AppleWebClient {
  private signingKey: Promise<CryptoKey> | undefined;

  constructor(
    @Inject(appleConfig.KEY)
    private readonly apple: ConfigType<typeof appleConfig>,
    @Inject(appConfig.KEY)
    private readonly app: ConfigType<typeof appConfig>,
  ) {
    super();
  }

  authorizationUrl({ state, hashedNonce }: AppleAuthorizationRequest): string {
    const web = this.requireWebConfig();
    const query = new URLSearchParams({
      response_type: 'code',
      response_mode: 'form_post',
      client_id: web.serviceId,
      redirect_uri: this.redirectUri(),
      scope: 'name email',
      state,
      nonce: hashedNonce,
    });
    return `${AUTHORIZATION_ENDPOINT}?${query.toString()}`;
  }

  async exchangeCode(code: string): Promise<string> {
    const web = this.requireWebConfig();
    const response = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: web.serviceId,
        client_secret: await this.clientSecret(),
        redirect_uri: this.redirectUri(),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Apple token endpoint answered ${response.status}`);
    }
    const body = (await response.json()) as { id_token?: unknown };
    if (typeof body.id_token !== 'string') {
      throw new Error('Apple token response carries no id_token');
    }
    return body.id_token;
  }

  private async clientSecret(): Promise<string> {
    const web = this.requireWebConfig();
    this.signingKey ??= importPKCS8(web.privateKey, 'ES256').catch(
      (error: unknown) => {
        this.signingKey = undefined;
        throw error;
      },
    );
    const issuedAt = Math.floor(Date.now() / 1000);
    return new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: web.keyId })
      .setIssuer(web.teamId)
      .setSubject(web.serviceId)
      .setAudience(APPLE_ISSUER)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + CLIENT_SECRET_TTL_SECONDS)
      .sign(await this.signingKey);
  }

  private redirectUri(): string {
    if (!this.app.apiBaseUrl) {
      throw new Error(
        'API_BASE_URL is required for Sign in with Apple on the web',
      );
    }
    return `${this.app.apiBaseUrl}/auth/apple/callback`;
  }

  private requireWebConfig() {
    if (!this.apple.web) {
      throw new Error('Sign in with Apple on the web is not configured');
    }
    return this.apple.web;
  }
}
