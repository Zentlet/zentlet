import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CurrentUser,
  EmailVerificationService,
  Public,
  SignInService,
} from '@nestjs/authentication';
import { EmailService } from '../../../../shared/infrastructure/email/email.service';
import { SignInWithPasswordUseCase } from '../../application/use-cases/sign-in-with-password/sign-in-with-password.use-case';
import { SignUpWithPasswordUseCase } from '../../application/use-cases/sign-up-with-password/sign-up-with-password.use-case';
import {
  EmailAlreadyRegisteredError,
  EmailNotVerifiedError,
  InvalidCredentialsError,
  LegalConsentRequiredError,
} from '../../domain/auth.errors';
import type { User } from '../../domain/user/user';
import {
  signInSchema,
  signUpSchema,
  type SignInBody,
  type SignUpBody,
} from './auth.schemas';

export const LEGAL_CONSENT_HEADER = 'x-legal-consent';

@Controller()
export class AuthController {
  constructor(
    private readonly signUpWithPassword: SignUpWithPasswordUseCase,
    private readonly signInWithPassword: SignInWithPasswordUseCase,
    private readonly signInService: SignInService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly emailService: EmailService,
  ) {}

  @Public()
  @Post('auth/sign-up')
  async signUp(
    @Body({ schema: signUpSchema }) body: SignUpBody,
    @Headers(LEGAL_CONSENT_HEADER) acceptedLegalVersion: string | undefined,
  ) {
    const { user } = await this.signUpWithPassword
      .execute({ ...body, acceptedLegalVersion: acceptedLegalVersion ?? null })
      .catch((error: unknown) => {
        if (error instanceof LegalConsentRequiredError) {
          throw new BadRequestException({
            code: 'LEGAL_CONSENT_REQUIRED',
            message: error.message,
          });
        }
        if (error instanceof EmailAlreadyRegisteredError)
          throw new ConflictException(error.message);
        throw error;
      });
    if (this.emailService.isConfigured()) {
      await this.emailVerificationService.send(user);
      return { user, emailVerificationRequired: true };
    }
    await this.signInService.signIn(user.id, { method: 'password' });
    return { user };
  }

  @Public()
  @Post('auth/sign-in')
  @HttpCode(200)
  async signIn(@Body({ schema: signInSchema }) body: SignInBody) {
    const { user } = await this.signInWithPassword
      .execute({
        ...body,
        requireVerifiedEmail: this.emailService.isConfigured(),
      })
      .catch(async (error: unknown) => {
        if (error instanceof InvalidCredentialsError)
          throw new UnauthorizedException(error.message);
        if (error instanceof EmailNotVerifiedError) {
          await this.emailVerificationService.send(error.user);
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
  me(@CurrentUser() user: User) {
    return { user };
  }
}
