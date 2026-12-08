import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentSession,
  CurrentUser,
  EmailVerificationService,
  Public,
  SignInService,
  TokenService,
} from '@nestjs/authentication';
import { EmailService } from '../../../../shared/infrastructure/email/email.service';
import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { DeleteAccountUseCase } from '../../application/use-cases/delete-account/delete-account.use-case';
import { GetCurrentAccountUseCase } from '../../application/use-cases/get-current-account/get-current-account.use-case';
import { SignInWithCredentialUseCase } from '../../application/use-cases/sign-in-with-credential/sign-in-with-credential.use-case';
import { SignUpWithCredentialUseCase } from '../../application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import {
  EmailAlreadyRegisteredError,
  EmailNotVerifiedError,
  InvalidCredentialsError,
  InvalidPasswordError,
  LegalConsentRequiredError,
  SessionNotFreshError,
} from '../../domain/auth.errors';
import type { User } from '../../../user/domain/user';
import { signInSchema, type SignInBody } from './schemas/sign-in.schema';
import { signUpSchema, type SignUpBody } from './schemas/sign-up.schema';
import {
  deleteAccountSchema,
  type DeleteAccountBody,
} from './schemas/delete-account.schema';
import { CaptchaGuard, RequireCaptcha } from '../guard/captcha.guard';
import { RateLimitGuard } from '../guard/rate-limit.guard';
import { EmailRateLimitGuard } from '../guard/email-rate-limit.guard';
import { RateLimit } from '../guard/rate-limit.types';
import { LEGAL_CONSENT_HEADER } from '../auth.constants';
import {
  sessionExpiresAt,
  sessionSignedInAt,
  type AuthenticatedSession,
} from './authenticated-session';

@UseGuards(RateLimitGuard, CaptchaGuard, EmailRateLimitGuard)
@Controller()
export class AuthController {
  constructor(
    private readonly signUpWithCredential: SignUpWithCredentialUseCase,
    private readonly signInWithCredential: SignInWithCredentialUseCase,
    private readonly signInService: SignInService,
    private readonly tokenService: TokenService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly emailService: EmailService,
    private readonly deleteAccountUseCase: DeleteAccountUseCase,
    private readonly getCurrentAccount: GetCurrentAccountUseCase,
    private readonly logger: Logger,
  ) {}

  @Public()
  @RequireCaptcha()
  @RateLimit({ name: 'sign-up', limit: 5, windowSeconds: 60 })
  @Post('auth/sign-up')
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
    await this.signInService.signIn(user.id, { method: 'password' });
    return { user };
  }

  @Public()
  @RequireCaptcha()
  @RateLimit({ name: 'sign-in', limit: 5, windowSeconds: 60, byEmail: true })
  @Post('auth/sign-in')
  @HttpCode(200)
  async signIn(@Body({ schema: signInSchema }) body: SignInBody) {
    const { user } = await this.signInWithCredential
      .execute({
        ...body,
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
    await this.signInService.signIn(user.id, { method: 'password' });
    return { user };
  }

  @Public()
  @Post('auth/sign-out')
  @HttpCode(204)
  async signOut() {
    await this.signInService.signOut();
  }

  @Get('me')
  async me(
    @CurrentUser() user: User,
    @CurrentSession() session: AuthenticatedSession,
  ) {
    const account = await this.getCurrentAccount.execute({ userId: user.id });
    return {
      user,
      session: { expiresAt: sessionExpiresAt(session) },
      hasPassword: account.hasPassword,
      onboardingCompletedAt: account.onboardingCompletedAt,
    };
  }

  @Delete('me')
  @HttpCode(204)
  @RateLimit({ name: 'delete-account', limit: 5, windowSeconds: 60 })
  async deleteAccount(
    @CurrentUser() user: User,
    @CurrentSession() session: AuthenticatedSession,
    @Body({ schema: deleteAccountSchema }) body: DeleteAccountBody,
  ) {
    await this.deleteAccountUseCase
      .execute({
        userId: user.id,
        password: body?.password,
        sessionCreatedAt: sessionSignedInAt(session),
      })
      .catch((error: unknown) => {
        if (error instanceof InvalidPasswordError) {
          throw new BadRequestException({
            code: 'INVALID_PASSWORD',
            message: error.message,
          });
        }
        if (error instanceof SessionNotFreshError) {
          throw new BadRequestException({
            code: 'SESSION_EXPIRED',
            message: error.message,
          });
        }
        throw error;
      });
    await this.signInService.signOut();
    await this.tokenService.revokeAll(user.id);
  }

  private async sendVerificationEmail(user: { id: string; email: string }): Promise<void> {
    try {
      await this.emailVerificationService.send(user);
    } catch (error) {
      this.logger.error({ err: error }, 'auth.verification_email_failed');
    }
  }
}
