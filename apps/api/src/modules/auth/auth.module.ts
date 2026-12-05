import { Module } from '@nestjs/common';
import { GetSessionUseCase } from './application/use-cases/get-session/get-session.use-case';
import { SignInWithAppleUseCase } from './application/use-cases/sign-in-with-apple/sign-in-with-apple.use-case';
import { SignInWithPasswordUseCase } from './application/use-cases/sign-in-with-password/sign-in-with-password.use-case';
import { SignOutUseCase } from './application/use-cases/sign-out/sign-out.use-case';
import { SignUpWithPasswordUseCase } from './application/use-cases/sign-up-with-password/sign-up-with-password.use-case';
import { AccountRepository } from './domain/account/account.repository';
import { AppleIdentityVerifier } from './domain/apple/apple-identity-verifier';
import { PasswordHasher } from './domain/password/password-hasher';
import { SessionRepository } from './domain/session/session.repository';
import { UserRepository } from './domain/user/user.repository';
import { JoseAppleIdentityVerifier } from './infrastructure/apple/jose-apple-identity-verifier';
import { PrismaAuthSessionStore } from './infrastructure/session/prisma-auth-session.store';
import { EmailVerificationMailer } from './infrastructure/account-email/email-verification.mailer';
import { PasswordResetMailer } from './infrastructure/account-email/password-reset.mailer';
import { PrismaEmailTokenStore } from './infrastructure/email-token/prisma-email-token.store';
import { OidcAccountLinker } from './infrastructure/oidc/oidc-account-linker';
import { PrismaOidcStateStore } from './infrastructure/oidc/prisma-oidc-state.store';
import { ResolveOAuthAccountUseCase } from './application/use-cases/resolve-oauth-account/resolve-oauth-account.use-case';
import { AuthController } from './presentation/http/auth.controller';
import { OidcController } from './presentation/http/oidc.controller';
import { EmailVerificationController } from './presentation/http/email-verification.controller';
import { PasswordResetController } from './presentation/http/password-reset.controller';
import { SessionAuth } from './presentation/session-auth.provider';
import { NodePasswordHasher } from './infrastructure/password/node-password-hasher';
import { PrismaAccountRepository } from './infrastructure/account/prisma-account.repository';
import { PrismaSessionRepository } from './infrastructure/session/prisma-session.repository';
import { PrismaUserRepository } from './infrastructure/user/prisma-user.repository';

@Module({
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
    SignUpWithPasswordUseCase,
    SignInWithPasswordUseCase,
    SignInWithAppleUseCase,
    GetSessionUseCase,
    SignOutUseCase,
    { provide: UserRepository, useClass: PrismaUserRepository },
    { provide: SessionRepository, useClass: PrismaSessionRepository },
    { provide: AccountRepository, useClass: PrismaAccountRepository },
    { provide: PasswordHasher, useClass: NodePasswordHasher },
    { provide: AppleIdentityVerifier, useClass: JoseAppleIdentityVerifier },
  ],
  exports: [
    SignUpWithPasswordUseCase,
    SignInWithPasswordUseCase,
    SignInWithAppleUseCase,
    GetSessionUseCase,
    SignOutUseCase,
  ],
})
export class AuthModule {}
