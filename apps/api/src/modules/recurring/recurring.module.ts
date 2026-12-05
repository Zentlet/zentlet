import { Module } from '@nestjs/common';

import { MaterializeDueTransactionsUseCase } from './application/use-cases/materialize-due-transactions/materialize-due-transactions.use-case';
import { StartRecurringSeriesUseCase } from './application/use-cases/start-recurring-series/start-recurring-series.use-case';
import { StopRecurringTransactionUseCase } from './application/use-cases/stop-recurring-transaction/stop-recurring-transaction.use-case';
import { CategoryOwnershipChecker } from './domain/category-ownership/category-ownership-checker';
import { RecurringTransactionRepository } from './domain/recurring-transaction/recurring-transaction.repository';
import { PrismaCategoryOwnershipChecker } from './infrastructure/category-ownership/prisma-category-ownership-checker';
import { PrismaRecurringTransactionRepository } from './infrastructure/recurring-transaction/prisma-recurring-transaction.repository';

@Module({
  providers: [
    StartRecurringSeriesUseCase,
    MaterializeDueTransactionsUseCase,
    StopRecurringTransactionUseCase,
    { provide: RecurringTransactionRepository, useClass: PrismaRecurringTransactionRepository },
    { provide: CategoryOwnershipChecker, useClass: PrismaCategoryOwnershipChecker },
  ],
  exports: [StartRecurringSeriesUseCase, MaterializeDueTransactionsUseCase, StopRecurringTransactionUseCase],
})
export class RecurringModule {}
