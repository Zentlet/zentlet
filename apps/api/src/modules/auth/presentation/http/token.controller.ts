import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  EmailVerificationService,
  Public,
  TokenService,
} from '@nestjs/authentication';
import { EmailService } from '../../../../shared/infrastructure/email/email.service';
import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { SignInWithCredentialUseCase } from '../../application/use-cases/sign-in-with-credential/sign-in-with-credential.use-case';
import { SignUpWithCredentialUseCase } from '../../application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import {
  EmailAlreadyRegisteredError,
  EmailNotVerifiedError,
  InvalidCredentialsError,
  LegalConsentRequiredError,
} from '../../domain/auth.errors';
import type { User } from '../../../user/domain/user';
import { LEGAL_CONSENT_HEADER } from '../auth.constants';
import { EmailRateLimitGuard } from '../guard/email-rate-limit.guard';
import { RateLimitGuard } from '../guard/rate-limit.guard';
import { RateLimit } from '../guard/rate-limit.types';
import { signInClaims } from './authenticated-session';
import { signUpSchema, type SignUpBody } from './schemas/sign-up.schema';
import {
  refreshTokenSchema,
  tokenSignInSchema,
  type RefreshTokenBody,
  type TokenSignInBody,
} from './schemas/token.schema';

const PASSWORD_AMR = ['pwd'];

@UseGuards(RateLimitGuard, EmailRateLimitGuard)
@Public()
@Controller('auth/token')
export class TokenController {
  constructor(
    private readonly signUpWithCredential: SignUpWithCredentialUseCase,
    private readonly signInWithCredential: SignInWithCredentialUseCase,
    private readonly tokenService: TokenService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly emailService: EmailService,
    private readonly logger: Logger,
  ) {}

  @RateLimit({ name: 'sign-in', limit: 5, windowSeconds: 60, byEmail: true })
  @Post()
  @HttpCode(200)
  async signIn(@Body({ schema: tokenSignInSchema }) body: TokenSignInBody) {
    const { user } = await this.signInWithCredential
      .execute({
        email: body.email,
        password: body.password,
        requireVerifiedEmail: this.emailService.isConfigured(),
      })
      .catch(async (error: unknown) => {
        if (error instanceof InvalidCredentialsError) {
          throw new UnauthorizedException({
            code: 'INVALID_CREDENTIALS',
            message: error.message,
          });
        }
        if (error instanceof EmailNotVerifiedError) {
          await this.sendVerificationEmail(error.user);
          throw new ForbiddenException({
            code: 'EMAIL_NOT_VERIFIED',
            message: error.message,
          });
        }
        throw error;
      });
    const tokens = await this.tokenService.issue(user.id, {
      method: 'password',
      claims: signInClaims(PASSWORD_AMR),
      ...(body.secondFactor ? { secondFactor: body.secondFactor } : {}),
    });
    return { ...tokens, user };
  }

  @RateLimit({ name: 'sign-up', limit: 5, windowSeconds: 60 })
  @Post('sign-up')
  async signUp(
    @Body({ schema: signUpSchema }) body: SignUpBody,
    @Headers(LEGAL_CONSENT_HEADER) acceptedLegalVersion: string | undefined,
  ) {
    const signedUp = await this.signUpWithCredential
      .execute({ ...body, acceptedLegalVersion: acceptedLegalVersion ?? null })
      .catch((error: unknown) => {
        if (error instanceof LegalConsentRequiredError) {
          throw new BadRequestException({
            code: 'LEGAL_CONSENT_REQUIRED',
            message: error.message,
          });
        }
        if (error instanceof EmailAlreadyRegisteredError) {
          return null;
        }
        throw error;
      });

    if (!signedUp) {
      return { emailVerificationRequired: true };
    }

    const { user } = signedUp;
    if (this.emailService.isConfigured()) {
      await this.sendVerificationEmail(user);
      return { emailVerificationRequired: true };
    }
    const tokens = await this.tokenService.issue(user.id, {
      method: 'password',
      claims: signInClaims(PASSWORD_AMR),
    });
    return { ...tokens, user };
  }

  @RateLimit({ name: 'token-refresh', limit: 30, windowSeconds: 60 })
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body({ schema: refreshTokenSchema }) body: RefreshTokenBody) {
    return this.tokenService.refresh(body.refreshToken);
  }

  @RateLimit({ name: 'token-revoke', limit: 30, windowSeconds: 60 })
  @Post('revoke')
  @HttpCode(204)
  async revoke(@Body({ schema: refreshTokenSchema }) body: RefreshTokenBody) {
    await this.tokenService.revoke(body.refreshToken);
  }

  private async sendVerificationEmail(user: Pick<User, 'id' | 'email'>): Promise<void> {
    try {
      await this.emailVerificationService.send(user);
    } catch (error) {
      this.logger.error({ err: error }, 'auth.verification_email_failed');
    }
  }
}
