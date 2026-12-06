import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AppleLoginStateInvalidError } from '../../domain/auth.errors';
import { AppleLoginStateRepository } from '../../domain/apple/apple-login-state.repository';
import { AppleWebClient } from '../../domain/apple/apple-web.client';
import type { User } from '../../../users/domain/user';
import { SignInWithAppleUseCase } from '../use-cases/sign-in-with-apple/sign-in-with-apple.use-case';
import { sha256Hex } from '../../domain/credentials/sha256-hex';

const LOGIN_TTL_MS = 10 * 60 * 1000;
const RANDOM_BYTES = 32;

export type StartedAppleLogin = {
  authorizationUrl: string;
  browserSecret: string;
};

export type FinishAppleLoginInput = {
  state: string;
  code: string;
  browserSecret: string | undefined;
  name: string | undefined;
};

export type FinishedAppleLogin = { user: User; redirectTo: string | undefined };

const randomToken = () => randomBytes(RANDOM_BYTES).toString('base64url');
function sameHash(expected: string, actual: string): boolean {
  const expectedBytes = Buffer.from(expected);
  const actualBytes = Buffer.from(actual);
  return (
    expectedBytes.length === actualBytes.length &&
    timingSafeEqual(expectedBytes, actualBytes)
  );
}

const SAFE_RELATIVE_PATH = /^\/(?!\/)[\x21-\x7e]*$/;
const MAX_REDIRECT_LENGTH = 512;

function isRelativePath(path: string | undefined): path is string {
  return (
    path !== undefined &&
    path.length <= MAX_REDIRECT_LENGTH &&
    SAFE_RELATIVE_PATH.test(path) &&
    !path.includes('\\')
  );
}

@Injectable()
export class AppleWebLoginService {
  constructor(
    private readonly appleWebClient: AppleWebClient,
    private readonly loginStates: AppleLoginStateRepository,
    private readonly signInWithApple: SignInWithAppleUseCase,
  ) {}

  async start(options: {
    allowSignUp: boolean;
    redirectTo: string | undefined;
  }): Promise<StartedAppleLogin> {
    const state = randomToken();
    const rawNonce = randomToken();
    const browserSecret = randomToken();

    await this.loginStates.save({
      state,
      rawNonce,
      browserSecretHash: sha256Hex(browserSecret),
      allowSignUp: options.allowSignUp,
      redirectTo: isRelativePath(options.redirectTo)
        ? options.redirectTo
        : undefined,
      expiresAt: new Date(Date.now() + LOGIN_TTL_MS),
    });

    return {
      authorizationUrl: this.appleWebClient.authorizationUrl({
        state,
        hashedNonce: sha256Hex(rawNonce),
      }),
      browserSecret,
    };
  }

  async finish(input: FinishAppleLoginInput): Promise<FinishedAppleLogin> {
    const loginState = await this.loginStates.consume(input.state);
    const startedByThisBrowser =
      loginState !== null &&
      loginState.expiresAt.getTime() > Date.now() &&
      input.browserSecret !== undefined &&
      sameHash(loginState.browserSecretHash, sha256Hex(input.browserSecret));
    if (!loginState || !startedByThisBrowser) {
      throw new AppleLoginStateInvalidError();
    }

    const identityToken = await this.appleWebClient.exchangeCode(input.code);
    const { user } = await this.signInWithApple.execute({
      identityToken,
      rawNonce: loginState.rawNonce,
      name: input.name,
      allowSignUp: loginState.allowSignUp,
    });
    return { user, redirectTo: loginState.redirectTo };
  }
}
