import {
  Body,
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Public, SignInService, TokenService } from '@nestjs/authentication';
import { SignInWithAppleUseCase } from '../../application/use-cases/sign-in-with-apple/sign-in-with-apple.use-case';
import { InvalidAppleIdentityError } from '../../domain/auth.errors';
import { LEGAL_VERSION } from '../../domain/consent/legal-consent';
import { oauthRefusalCode } from '../../infrastructure/oidc/oauth-refusal-code';
import { LEGAL_CONSENT_HEADER } from '../auth.constants';
import { RateLimitGuard } from '../guard/rate-limit.guard';
import { RateLimit } from '../guard/rate-limit.types';
import {
  appleSignInSchema,
  type AppleSignInBody,
} from './schemas/apple-sign-in.schema';
import { signInClaims } from './authenticated-session';
import {
  appleTokenSignInSchema,
  type AppleTokenSignInBody,
} from './schemas/token.schema';

const APPLE_AMR = ['fed'];

function refusal(code: string) {
  return new ForbiddenException({ code, message: code });
}

@UseGuards(RateLimitGuard)
@Public()
@Controller('auth/apple')
export class AppleController {
  constructor(
    private readonly signInWithApple: SignInWithAppleUseCase,
    private readonly signInService: SignInService,
    private readonly tokenService: TokenService,
  ) {}

  @RateLimit({ name: 'apple-sign-in', limit: 20, windowSeconds: 60 })
  @Post()
  @HttpCode(200)
  async signIn(
    @Body({ schema: appleSignInSchema }) body: AppleSignInBody,
    @Headers(LEGAL_CONSENT_HEADER) acceptedLegalVersion: string | undefined,
  ) {
    const { user } = await this.signInWithApple
      .execute({
        identityToken: body.identityToken,
        rawNonce: body.nonce,
        name: body.name,
        allowSignUp: acceptedLegalVersion === LEGAL_VERSION,
      })
      .catch((error: unknown) => {
        throw this.toHttpError(error);
      });

    const issued = await this.signInService.signIn(user.id, {
      method: 'apple',
    });
    return { user, mfaRequired: issued.session.mfa === 'pending' };
  }

  @RateLimit({ name: 'apple-sign-in', limit: 20, windowSeconds: 60 })
  @Post('token')
  @HttpCode(200)
  async signInForTokens(
    @Body({ schema: appleTokenSignInSchema }) body: AppleTokenSignInBody,
    @Headers(LEGAL_CONSENT_HEADER) acceptedLegalVersion: string | undefined,
  ) {
    const { user } = await this.signInWithApple
      .execute({
        identityToken: body.identityToken,
        rawNonce: body.nonce,
        name: body.name,
        allowSignUp: acceptedLegalVersion === LEGAL_VERSION,
      })
      .catch((error: unknown) => {
        throw this.toHttpError(error);
      });

    const tokens = await this.tokenService.issue(user.id, {
      method: 'apple',
      claims: signInClaims(APPLE_AMR),
      ...(body.secondFactor ? { secondFactor: body.secondFactor } : {}),
    });
    return { ...tokens, user };
  }

  private toHttpError(error: unknown): unknown {
    if (error instanceof InvalidAppleIdentityError) {
      return new UnauthorizedException({
        code: 'INVALID_APPLE_TOKEN',
        message: error.message,
      });
    }
    const code = oauthRefusalCode(error);
    if (code) {
      return refusal(code);
    }
    return error;
  }
}
