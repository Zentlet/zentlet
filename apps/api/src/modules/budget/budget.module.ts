import { Module } from '@nestjs/common';

import { TransactionModule } from '../transaction/index';
import { CheckBudgetUseCase } from './application/use-cases/check-budget/check-budget.use-case';
import { CreateBudgetUseCase } from './application/use-cases/create-budget/create-budget.use-case';
import { DeleteBudgetUseCase } from './application/use-cases/delete-budget/delete-budget.use-case';
import { GetBudgetUseCase } from './application/use-cases/get-budget/get-budget.use-case';
import { ListBudgetsUseCase } from './application/use-cases/list-budgets/list-budgets.use-case';
import { ReplaceBudgetAlertsUseCase } from './application/use-cases/replace-budget-alerts/replace-budget-alerts.use-case';
import { SetBudgetLimitUseCase } from './application/use-cases/set-budget-limit/set-budget-limit.use-case';
import { BudgetRepository } from './domain/budget/budget.repository';
import { BudgetAlertRepository } from './domain/budget-alert/budget-alert.repository';
import { BudgetLimitRepository } from './domain/budget-limit/budget-limit.repository';
import { BudgetNotifier } from './domain/budget-notifier';
import { CategoryOwnershipPort } from './domain/category-ownership.port';
import { ListPlacementPort } from './domain/list-placement.port';
import { PrismaBudgetRepository } from './infrastructure/budget/prisma-budget.repository';
import { PrismaBudgetAlertRepository } from './infrastructure/budget-alert/prisma-budget-alert.repository';
import { PrismaBudgetLimitRepository } from './infrastructure/budget-limit/prisma-budget-limit.repository';
import { LoggerBudgetNotifier } from './infrastructure/logger-budget-notifier';
import { PrismaCategoryOwnershipAdapter } from './infrastructure/prisma-category-ownership.adapter';
import { PrismaListPlacementAdapter } from './infrastructure/prisma-list-placement.adapter';
import { BudgetController } from './presentation/http/budget.controller';

@Module({
  imports: [TransactionModule],
  controllers: [BudgetController],
  providers: [
    ListBudgetsUseCase,
    CreateBudgetUseCase,
    DeleteBudgetUseCase,
    SetBudgetLimitUseCase,
    ReplaceBudgetAlertsUseCase,
    GetBudgetUseCase,
    CheckBudgetUseCase,
    { provide: BudgetRepository, useClass: PrismaBudgetRepository },
    { provide: BudgetLimitRepository, useClass: PrismaBudgetLimitRepository },
    { provide: BudgetAlertRepository, useClass: PrismaBudgetAlertRepository },
    { provide: BudgetNotifier, useClass: LoggerBudgetNotifier },
    { provide: CategoryOwnershipPort, useClass: PrismaCategoryOwnershipAdapter },
    { provide: ListPlacementPort, useClass: PrismaListPlacementAdapter },
  ],
  exports: [CreateBudgetUseCase, SetBudgetLimitUseCase, ReplaceBudgetAlertsUseCase, GetBudgetUseCase, CheckBudgetUseCase],
})
export class BudgetModule {}
