import { Injectable } from '@nestjs/common';

import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { SummarizeTransactionsUseCase } from '../../../../transaction/index';
import { BudgetRepository } from '../../../domain/budget/budget.repository';
import { BudgetAlertRepository } from '../../../domain/budget-alert/budget-alert.repository';
import { BudgetLimitRepository } from '../../../domain/budget-limit/budget-limit.repository';
import type { BudgetNotification } from '../../../domain/budget-notifier';
import { BudgetNotifier } from '../../../domain/budget-notifier';
import { BudgetNotFoundError } from '../../../domain/budget.errors';
import { crossedAlert } from '../../rules/alert.rules';
import { activePeriod, fromISODate, limitAt, toISODate } from '../../rules/period.rules';
import type { CheckBudgetInput } from './check-budget.input';
import type { CheckBudgetOutput } from './check-budget.output';

const ONE_MS = 1;

@Injectable()
export class CheckBudgetUseCase {
  constructor(
    private readonly budgetRepository: BudgetRepository,
    private readonly budgetLimitRepository: BudgetLimitRepository,
    private readonly budgetAlertRepository: BudgetAlertRepository,
    private readonly summarizeTransactions: SummarizeTransactionsUseCase,
    private readonly budgetNotifier: BudgetNotifier,
    private readonly logger: Logger,
  ) {}

  async execute(input: CheckBudgetInput, now = new Date()): Promise<CheckBudgetOutput> {
    const budget = await this.budgetRepository.findOwned(input.budgetId, input.userId);
    if (!budget) {
      throw new BudgetNotFoundError(input.budgetId);
    }

    const today = toISODate(now);
    const period = activePeriod(
      { kind: budget.kind, periodUnit: budget.periodUnit, periodCount: budget.periodCount, startDate: toISODate(budget.startDate) },
      today,
    );
    if (!period) {
      return { checked: false };
    }

    const limits = await this.budgetLimitRepository.findAllByBudgetId(budget.id);
    const limit = limitAt(
      toISODate(budget.startDate),
      limits.map((entry) => ({ effectiveFrom: toISODate(entry.effectiveFrom), amount: entry.amount })),
      period.from,
    );
    if (limit === null) {
      return { checked: false };
    }

    const [{ total: spent }, alerts] = await Promise.all([
      this.summarizeTransactions.execute({
        userId: budget.userId,
        type: 'expense',
        categoryId: budget.categoryId,
        listId: budget.listId,
        from: fromISODate(period.from),
        // `period.to` is the exclusive start of the NEXT period. The shared
        // SummarizeTransactionsUseCase filters with `lte`, not `lt`, so a
        // transaction dated exactly at that boundary would otherwise be
        // double-counted into both this period and the next one. Step back
        // one millisecond to make the inclusive upper bound land on the last
        // instant of this period instead.
        to: new Date(fromISODate(period.to).getTime() - ONE_MS),
      }),
      this.budgetAlertRepository.findAllByBudgetId(budget.id),
    ]);

    const crossed = crossedAlert(spent, limit, alerts);
    if (!crossed) {
      return { checked: true, spent, limit, notified: false };
    }

    const notified = await this.tryNotify({
      userId: budget.userId,
      budgetId: budget.id,
      categoryId: budget.categoryId,
      periodFrom: period.from,
      spent,
      limit,
      notice: crossed,
    });

    return { checked: true, spent, limit, notified };
  }

  private async tryNotify(notification: BudgetNotification): Promise<boolean> {
    try {
      await this.budgetNotifier.notify(notification);
      return true;
    } catch (error) {
      this.logger.error({ err: error, budgetId: notification.budgetId }, 'budget.notify_failed');
      return false;
    }
  }
}
