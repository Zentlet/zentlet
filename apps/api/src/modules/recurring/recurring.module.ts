import { forwardRef, Module } from '@nestjs/common';

import { BudgetModule } from '../budget/budget.module';
import { TransactionModule } from '../transaction/index';
import { UserPreferenceModule } from '../user-preference/user-preference.module';
import { GetRecurringTransactionUseCase } from './application/use-cases/get-recurring-transaction/get-recurring-transaction.use-case';
import { MaterializeDueTransactionsUseCase } from './application/use-cases/materialize-due-transactions/materialize-due-transactions.use-case';
import { StartRecurringSeriesUseCase } from './application/use-cases/start-recurring-series/start-recurring-series.use-case';
import { StopRecurringTransactionUseCase } from './application/use-cases/stop-recurring-transaction/stop-recurring-transaction.use-case';
import { BudgetMonitorPort } from './domain/budget-monitor.port';
import { CategoryOwnershipPort } from './domain/category-ownership.port';
import { PrivateListPort } from './domain/private-list.port';
import { RecurringTransactionRepository } from './domain/recurring-transaction/recurring-transaction.repository';
import { UserTimezonePort } from './domain/user-timezone.port';
import { BudgetModuleMonitorAdapter } from './infrastructure/budget-monitor/budget-module-monitor.adapter';
import { PrismaCategoryOwnershipAdapter } from './infrastructure/category-ownership/prisma-category-ownership.adapter';
import { TransactionPrivateListAdapter } from './infrastructure/private-list/transaction-private-list.adapter';
import { PrismaRecurringTransactionRepository } from './infrastructure/recurring-transaction/prisma-recurring-transaction.repository';
import { UserPreferenceTimezoneAdapter } from './infrastructure/user-timezone/user-preference-timezone.adapter';
import { RecurringCronController } from './presentation/http/recurring-cron.controller';
import { RecurringTransactionController } from './presentation/http/recurring-transaction.controller';

@Module({
  imports: [forwardRef(() => TransactionModule), forwardRef(() => BudgetModule), UserPreferenceModule],
  controllers: [RecurringTransactionController, RecurringCronController],
  providers: [
    StartRecurringSeriesUseCase,
    GetRecurringTransactionUseCase,
    MaterializeDueTransactionsUseCase,
    StopRecurringTransactionUseCase,
    { provide: RecurringTransactionRepository, useClass: PrismaRecurringTransactionRepository },
    { provide: CategoryOwnershipPort, useClass: PrismaCategoryOwnershipAdapter },
    { provide: UserTimezonePort, useClass: UserPreferenceTimezoneAdapter },
    { provide: PrivateListPort, useClass: TransactionPrivateListAdapter },
    { provide: BudgetMonitorPort, useClass: BudgetModuleMonitorAdapter },
  ],
  exports: [StartRecurringSeriesUseCase, MaterializeDueTransactionsUseCase, StopRecurringTransactionUseCase],
})
export class RecurringModule {}
