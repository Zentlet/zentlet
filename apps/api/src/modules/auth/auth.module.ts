import { Module } from '@nestjs/common';
import { SignInWithCredentialUseCase } from './application/use-cases/sign-in-with-credential/sign-in-with-credential.use-case';
import { SignUpWithCredentialUseCase } from './application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import { AccountRepository } from './domain/account/account.repository';
import { PrismaAuthSessionRepository } from './infrastructure/session/prisma-auth-session.repository';
import { PrismaRefreshTokenRepository } from './infrastructure/session/prisma-refresh-token.repository';
import { EmailVerificationMailer } from './infrastructure/auth-email/email-verification.mailer';
import { PasswordResetMailer } from './infrastructure/auth-email/password-reset.mailer';
import { PrismaEmailTokenRepository } from './infrastructure/auth-email/prisma-email-token.repository';
import { OidcAccountLinker } from './infrastructure/oidc/oidc-account-linker';
import { PrismaOidcStateRepository } from './infrastructure/oidc/prisma-oidc-state.repository';
import { ResolveOAuthAccountUseCase } from './application/use-cases/resolve-oauth-account/resolve-oauth-account.use-case';
import { AuthController } from './presentation/http/auth.controller';
import { OidcController } from './presentation/http/oidc.controller';
import { AppleWebController } from './presentation/http/apple-web.controller';
import { AppleWebLoginService } from './application/services/apple-web-login.service';
import { AppleWebClient } from './domain/apple/apple-web.client';
import { AppleLoginStateRepository } from './domain/apple/apple-login-state.repository';
import { HttpAppleWebClient } from './infrastructure/apple/http-apple-web.client';
import { PrismaAppleLoginStateRepository } from './infrastructure/apple/prisma-apple-login-state.repository';
import { GetCurrentAccountUseCase } from './application/use-cases/get-current-account/get-current-account.use-case';
import { AppleController } from './presentation/http/apple.controller';
import { SignInWithAppleUseCase } from './application/use-cases/sign-in-with-apple/sign-in-with-apple.use-case';
import { AppleIdentityVerifier } from './domain/credentials/apple-identity-verifier';
import { JoseAppleIdentityVerifier } from './infrastructure/credentials/jose-apple-identity-verifier';
import { MfaController } from './presentation/http/mfa.controller';
import { PasskeyController } from './presentation/http/passkey.controller';
import { MagicLinkController } from './presentation/http/magic-link.controller';
import { PrismaMfaRepository } from './infrastructure/mfa/prisma-mfa.repository';
import { PrismaPasskeyRepository } from './infrastructure/passkey/prisma-passkey.repository';
import { PasskeyAccounts } from './infrastructure/passkey/passkey-accounts';
import { PrismaMagicLinkRepository } from './infrastructure/magic-link/prisma-magic-link.repository';
import { PrismaMagicLinkCodeRepository } from './infrastructure/magic-link/prisma-magic-link-code.repository';
import { MagicLinkMailer } from './infrastructure/magic-link/magic-link.mailer';
import { EmailVerificationController } from './presentation/http/email-verification.controller';
import { PasswordResetController } from './presentation/http/password-reset.controller';
import { SessionAuth } from './presentation/http/session-auth.provider';
import { JwtAuth } from './presentation/http/jwt-auth.provider';
import { TokenController } from './presentation/http/token.controller';
import { CaptchaVerifier } from './domain/captcha-verifier';
import { TurnstileCaptchaVerifier } from './infrastructure/captcha/turnstile-captcha-verifier';
import { DeleteAccountUseCase } from './application/use-cases/delete-account/delete-account.use-case';
import { NewUserOnboardingService } from './application/services/new-user-onboarding.service';
import { LegalConsentRepository } from './domain/consent/legal-consent.repository';
import { PrismaLegalConsentRepository } from './infrastructure/consent/prisma-legal-consent.repository';
import { TransactionModule } from '../transaction/transaction.module';
import { UserModule } from '../user/user.module';
import { NodePasswordHasher } from './infrastructure/credentials/node-password-hasher';
import { PrismaAccountRepository } from './infrastructure/account/prisma-account.repository';

@Module({
  imports: [UserModule, TransactionModule],
  controllers: [
    AuthController,
    TokenController,
    EmailVerificationController,
    PasswordResetController,
    OidcController,
    AppleController,
    AppleWebController,
    MfaController,
    PasskeyController,
    MagicLinkController,
  ],
  providers: [
    SessionAuth,
    JwtAuth,
    PrismaAuthSessionRepository,
    PrismaRefreshTokenRepository,
    PrismaEmailTokenRepository,
    PrismaOidcStateRepository,
    PrismaMfaRepository,
    PrismaPasskeyRepository,
    PrismaMagicLinkRepository,
    PrismaMagicLinkCodeRepository,
    PasskeyAccounts,
    MagicLinkMailer,
    OidcAccountLinker,
    ResolveOAuthAccountUseCase,
    EmailVerificationMailer,
    PasswordResetMailer,
    SignUpWithCredentialUseCase,
    SignInWithCredentialUseCase,
    SignInWithAppleUseCase,
    GetCurrentAccountUseCase,
    AppleWebLoginService,
    { provide: AppleWebClient, useClass: HttpAppleWebClient },
    {
      provide: AppleLoginStateRepository,
      useClass: PrismaAppleLoginStateRepository,
    },
    { provide: AppleIdentityVerifier, useClass: JoseAppleIdentityVerifier },
    DeleteAccountUseCase,
    NewUserOnboardingService,
    { provide: LegalConsentRepository, useClass: PrismaLegalConsentRepository },
    { provide: AccountRepository, useClass: PrismaAccountRepository },
    NodePasswordHasher,
    { provide: CaptchaVerifier, useClass: TurnstileCaptchaVerifier },
  ],
  exports: [SignUpWithCredentialUseCase, SignInWithCredentialUseCase],
})
export class AuthModule {}
