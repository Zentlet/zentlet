import { Injectable } from '@nestjs/common';

import { SummarizeTransactionsUseCase } from '../../../../transaction/application/use-cases/summarize-transactions/summarize-transactions.use-case';
import { AccountPreferencesPort, type BudgetAccountPreferences } from '../../../domain/account-preferences.port';
import type { CategoryBudget } from '../../../domain/budget/budget';
import { BudgetRepository } from '../../../domain/budget/budget.repository';
import { BudgetAlertRepository } from '../../../domain/budget-alert/budget-alert.repository';
import { BudgetLimitRepository } from '../../../domain/budget-limit/budget-limit.repository';
import { BudgetNotifier } from '../../../domain/budget-notifier';
import { dueBudgetNotice, noticeKeyPrefix } from '../../rules/alert.rules';
import { activePeriod, fromISODate, isoDateIn, limitAt, toISODate } from '../../rules/period.rules';
import type { CheckBudgetInput } from './check-budget.input';

const ONE_MS = 1;

@Injectable()
export class CheckBudgetUseCase {
  constructor(
    private readonly budgetRepository: BudgetRepository,
    private readonly budgetLimitRepository: BudgetLimitRepository,
    private readonly budgetAlertRepository: BudgetAlertRepository,
    private readonly summarizeTransactions: SummarizeTransactionsUseCase,
    private readonly accountPreferences: AccountPreferencesPort,
    private readonly budgetNotifier: BudgetNotifier,
  ) {}

  async execute(input: CheckBudgetInput): Promise<void> {
    const [budgets, preferences] = await Promise.all([
      this.budgetRepository.findAllOwnedByCategory(input.userId, input.categoryId),
      this.accountPreferences.find(input.userId),
    ]);

    await Promise.all(budgets.map((budget) => this.checkListBudget(budget, preferences)));
  }

  private async checkListBudget(budget: CategoryBudget, { currency, timezone }: BudgetAccountPreferences): Promise<void> {
    const startDate = toISODate(budget.startDate);
    const userToday = isoDateIn(timezone, new Date());

    const period = activePeriod(
      { kind: budget.kind, periodUnit: budget.periodUnit, periodCount: budget.periodCount, startDate },
      userToday,
    );
    if (!period) {
      return;
    }

    const limits = await this.budgetLimitRepository.findAllByBudgetId(budget.id);
    const limit = limitAt(
      startDate,
      limits.map((entry) => ({ effectiveFrom: toISODate(entry.effectiveFrom), amount: entry.amount })),
      period.from,
    );
    if (limit === null) {
      return;
    }

    const [{ total: spent }, alerts, sentKeys] = await Promise.all([
      this.summarizeTransactions.execute({
        userId: budget.userId,
        type: 'expense',
        categoryId: budget.categoryId,
        listId: budget.listId,
        from: fromISODate(period.from),
        to: new Date(fromISODate(period.to).getTime() - ONE_MS),
      }),
      this.budgetAlertRepository.findAllByBudgetId(budget.id),
      this.budgetNotifier.sentKeys(budget.userId, noticeKeyPrefix(budget.id, period.from)),
    ]);

    const notice = dueBudgetNotice({ budgetId: budget.id, periodFrom: period.from, spent, limit, alerts, sentKeys });
    if (!notice) {
      return;
    }

    await this.budgetNotifier.notify({
      ...notice,
      userId: budget.userId,
      data: { budgetId: budget.id, categoryName: budget.categoryName, currency, spent, limit, periodFrom: period.from },
    });
  }
}
