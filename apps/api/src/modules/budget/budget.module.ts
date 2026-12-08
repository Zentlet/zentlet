import { forwardRef, Module } from '@nestjs/common';

import { NotificationModule } from '../notification/notification.module';
import { TransactionModule } from '../transaction/transaction.module';
import { UserPreferenceModule } from '../user-preference/user-preference.module';
import { CheckBudgetUseCase } from './application/use-cases/check-budget/check-budget.use-case';
import { CreateBudgetUseCase } from './application/use-cases/create-budget/create-budget.use-case';
import { DeleteBudgetUseCase } from './application/use-cases/delete-budget/delete-budget.use-case';
import { GetBudgetUseCase } from './application/use-cases/get-budget/get-budget.use-case';
import { ListBudgetsUseCase } from './application/use-cases/list-budgets/list-budgets.use-case';
import { ReplaceBudgetAlertsUseCase } from './application/use-cases/replace-budget-alerts/replace-budget-alerts.use-case';
import { SetBudgetLimitUseCase } from './application/use-cases/set-budget-limit/set-budget-limit.use-case';
import { AccountPreferencesPort } from './domain/account-preferences.port';
import { BudgetRepository } from './domain/budget/budget.repository';
import { BudgetAlertRepository } from './domain/budget-alert/budget-alert.repository';
import { BudgetLimitRepository } from './domain/budget-limit/budget-limit.repository';
import { BudgetMonitor } from './domain/budget-monitor';
import { BudgetNotifier } from './domain/budget-notifier';
import { CategoryOwnershipPort } from './domain/category-ownership.port';
import { ListPlacementPort } from './domain/list-placement.port';
import { BackgroundBudgetMonitor } from './infrastructure/background-budget-monitor';
import { PrismaBudgetRepository } from './infrastructure/budget/prisma-budget.repository';
import { PrismaBudgetAlertRepository } from './infrastructure/budget-alert/prisma-budget-alert.repository';
import { PrismaBudgetLimitRepository } from './infrastructure/budget-limit/prisma-budget-limit.repository';
import { NotificationBudgetNotifier } from './infrastructure/notification-budget-notifier';
import { PrismaCategoryOwnershipAdapter } from './infrastructure/prisma-category-ownership.adapter';
import { PrismaListPlacementAdapter } from './infrastructure/prisma-list-placement.adapter';
import { UserPreferenceAccountPreferencesAdapter } from './infrastructure/user-preference-account-preferences.adapter';
import { BudgetController } from './presentation/http/budget.controller';

@Module({
  imports: [forwardRef(() => TransactionModule), NotificationModule, UserPreferenceModule],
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
    { provide: BudgetNotifier, useClass: NotificationBudgetNotifier },
    { provide: BudgetMonitor, useClass: BackgroundBudgetMonitor },
    { provide: AccountPreferencesPort, useClass: UserPreferenceAccountPreferencesAdapter },
    { provide: CategoryOwnershipPort, useClass: PrismaCategoryOwnershipAdapter },
    { provide: ListPlacementPort, useClass: PrismaListPlacementAdapter },
  ],
  exports: [CreateBudgetUseCase, SetBudgetLimitUseCase, ReplaceBudgetAlertsUseCase, GetBudgetUseCase, CheckBudgetUseCase, BudgetMonitor],
})
export class BudgetModule {}
