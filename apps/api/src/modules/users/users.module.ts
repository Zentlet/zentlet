import { Module } from '@nestjs/common';

import { BillingModule } from '../billing/billing.module';
import { TransactionModule } from '../transaction/transaction.module';
import { DeleteUserUseCase } from './application/use-cases/delete-user/delete-user.use-case';
import { UserRepository } from './domain/user/user.repository';
import { PrismaUserRepository } from './infrastructure/user/prisma-user.repository';

@Module({
  imports: [BillingModule, TransactionModule],
  providers: [
    DeleteUserUseCase,
    { provide: UserRepository, useClass: PrismaUserRepository },
  ],
  exports: [DeleteUserUseCase, UserRepository],
})
export class UsersModule {}
