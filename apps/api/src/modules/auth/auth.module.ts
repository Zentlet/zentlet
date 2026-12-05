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
import { NodePasswordHasher } from './infrastructure/password/node-password-hasher';
import { PrismaAccountRepository } from './infrastructure/account/prisma-account.repository';
import { PrismaSessionRepository } from './infrastructure/session/prisma-session.repository';
import { PrismaUserRepository } from './infrastructure/user/prisma-user.repository';

@Module({
  providers: [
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
