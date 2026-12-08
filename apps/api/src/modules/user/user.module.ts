import { Module } from '@nestjs/common';

import { BillingModule } from '../billing/billing.module';
import { TransactionModule } from '../transaction/transaction.module';
import { CompleteOnboardingUseCase } from './application/use-cases/complete-onboarding/complete-onboarding.use-case';
import { DeleteUserUseCase } from './application/use-cases/delete-user/delete-user.use-case';
import { UserRepository } from './domain/user.repository';
import { PrismaUserRepository } from './infrastructure/prisma-user.repository';
import { OnboardingController } from './presentation/http/onboarding.controller';

@Module({
  imports: [BillingModule, TransactionModule],
  controllers: [OnboardingController],
  providers: [
    CompleteOnboardingUseCase,
    DeleteUserUseCase,
    { provide: UserRepository, useClass: PrismaUserRepository },
  ],
  exports: [DeleteUserUseCase, UserRepository],
})
export class UserModule {}
