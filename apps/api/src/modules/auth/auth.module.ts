import { Module } from '@nestjs/common';
import { GetSessionUseCase } from './application/use-cases/get-session/get-session.use-case';
import { SignInWithAppleUseCase } from './application/use-cases/sign-in-with-apple/sign-in-with-apple.use-case';
import { SignInWithPasswordUseCase } from './application/use-cases/sign-in-with-password/sign-in-with-password.use-case';
import { SignOutUseCase } from './application/use-cases/sign-out/sign-out.use-case';
import { SignUpWithCredentialUseCase } from './application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import { AccountRepository } from './domain/account/account.repository';
import { AppleIdentityVerifier } from './domain/credentials/apple-identity-verifier';
import { PasswordHasher } from './domain/credentials/password-hasher';
import { SessionRepository } from './domain/session/session.repository';
import { JoseAppleIdentityVerifier } from './infrastructure/credentials/jose-apple-identity-verifier';
import { PrismaAuthSessionStore } from './infrastructure/session/prisma-auth-session.store';
import { EmailVerificationMailer } from './infrastructure/auth-email/email-verification.mailer';
import { PasswordResetMailer } from './infrastructure/auth-email/password-reset.mailer';
import { PrismaEmailTokenStore } from './infrastructure/auth-email/prisma-email-token.store';
import { OidcAccountLinker } from './infrastructure/oidc/oidc-account-linker';
import { PrismaOidcStateStore } from './infrastructure/oidc/prisma-oidc-state.store';
import { ResolveOAuthAccountUseCase } from './application/use-cases/resolve-oauth-account/resolve-oauth-account.use-case';
import { AuthController } from './presentation/http/auth.controller';
import { OidcController } from './presentation/http/oidc.controller';
import { EmailVerificationController } from './presentation/http/email-verification.controller';
import { PasswordResetController } from './presentation/http/password-reset.controller';
import { SessionAuth } from './presentation/http/session-auth.provider';
import { CaptchaVerifier } from './domain/captcha/captcha-verifier';
import { TurnstileCaptchaVerifier } from './infrastructure/captcha/turnstile-captcha-verifier';
import { DeleteAccountUseCase } from './application/use-cases/delete-account/delete-account.use-case';
import { NewUserOnboardingService } from './application/services/new-user-onboarding.service';
import { LegalConsentRepository } from './domain/consent/legal-consent.repository';
import { PrismaLegalConsentRepository } from './infrastructure/consent/prisma-legal-consent.repository';
import { TransactionModule } from '../transaction/transaction.module';
import { UsersModule } from '../users/users.module';
import { NodePasswordHasher } from './infrastructure/credentials/node-password-hasher';
import { PrismaAccountRepository } from './infrastructure/account/prisma-account.repository';
import { PrismaSessionRepository } from './infrastructure/session/prisma-session.repository';

@Module({
  imports: [UsersModule, TransactionModule],
  controllers: [
    AuthController,
    EmailVerificationController,
    PasswordResetController,
    OidcController,
  ],
  providers: [
    SessionAuth,
    PrismaAuthSessionStore,
    PrismaEmailTokenStore,
    PrismaOidcStateStore,
    OidcAccountLinker,
    ResolveOAuthAccountUseCase,
    EmailVerificationMailer,
    PasswordResetMailer,
    SignUpWithCredentialUseCase,
    SignInWithPasswordUseCase,
    SignInWithAppleUseCase,
    DeleteAccountUseCase,
    NewUserOnboardingService,
    { provide: LegalConsentRepository, useClass: PrismaLegalConsentRepository },
    GetSessionUseCase,
    SignOutUseCase,
    { provide: SessionRepository, useClass: PrismaSessionRepository },
    { provide: AccountRepository, useClass: PrismaAccountRepository },
    { provide: PasswordHasher, useClass: NodePasswordHasher },
    { provide: CaptchaVerifier, useClass: TurnstileCaptchaVerifier },
    { provide: AppleIdentityVerifier, useClass: JoseAppleIdentityVerifier },
  ],
  exports: [
    SignUpWithCredentialUseCase,
    SignInWithPasswordUseCase,
    SignInWithAppleUseCase,
    GetSessionUseCase,
    SignOutUseCase,
  ],
})
export class AuthModule {}
