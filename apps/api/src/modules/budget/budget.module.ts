import { Module } from '@nestjs/common';

import { TransactionModule } from '../transaction/index';
import { CheckBudgetUseCase } from './application/use-cases/check-budget/check-budget.use-case';
import { CreateBudgetUseCase } from './application/use-cases/create-budget/create-budget.use-case';
import { GetBudgetUseCase } from './application/use-cases/get-budget/get-budget.use-case';
import { ReplaceBudgetAlertsUseCase } from './application/use-cases/replace-budget-alerts/replace-budget-alerts.use-case';
import { SetBudgetLimitUseCase } from './application/use-cases/set-budget-limit/set-budget-limit.use-case';
import { BudgetRepository } from './domain/budget/budget.repository';
import { BudgetAlertRepository } from './domain/budget-alert/budget-alert.repository';
import { BudgetLimitRepository } from './domain/budget-limit/budget-limit.repository';
import { BudgetNotifier } from './domain/budget-notifier';
import { PrismaBudgetRepository } from './infrastructure/budget/prisma-budget.repository';
import { PrismaBudgetAlertRepository } from './infrastructure/budget-alert/prisma-budget-alert.repository';
import { PrismaBudgetLimitRepository } from './infrastructure/budget-limit/prisma-budget-limit.repository';
import { LoggerBudgetNotifier } from './infrastructure/budget-notifier/logger-budget-notifier';

@Module({
  imports: [TransactionModule],
  providers: [
    CreateBudgetUseCase,
    SetBudgetLimitUseCase,
    ReplaceBudgetAlertsUseCase,
    GetBudgetUseCase,
    CheckBudgetUseCase,
    { provide: BudgetRepository, useClass: PrismaBudgetRepository },
    { provide: BudgetLimitRepository, useClass: PrismaBudgetLimitRepository },
    { provide: BudgetAlertRepository, useClass: PrismaBudgetAlertRepository },
    { provide: BudgetNotifier, useClass: LoggerBudgetNotifier },
  ],
  exports: [CreateBudgetUseCase, SetBudgetLimitUseCase, ReplaceBudgetAlertsUseCase, GetBudgetUseCase, CheckBudgetUseCase],
})
export class BudgetModule {}
