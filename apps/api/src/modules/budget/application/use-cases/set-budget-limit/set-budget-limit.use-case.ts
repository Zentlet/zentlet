import { Injectable } from '@nestjs/common';

import { BudgetRepository } from '../../../domain/budget/budget.repository';
import { BudgetLimitRepository } from '../../../domain/budget-limit/budget-limit.repository';
import { BudgetMonitor } from '../../../domain/budget-monitor';
import { BudgetNotFoundError, InvalidPeriodStartError, LimitBeforeStartDateError, SinglePeriodLimitError } from '../../../domain/budget.errors';
import { isPeriodStart, toISODate } from '../../rules/period.rules';
import type { SetBudgetLimitInput } from './set-budget-limit.input';
import type { SetBudgetLimitOutput } from './set-budget-limit.output';

@Injectable()
export class SetBudgetLimitUseCase {
  constructor(
    private readonly budgetRepository: BudgetRepository,
    private readonly budgetLimitRepository: BudgetLimitRepository,
    private readonly budgetMonitor: BudgetMonitor,
  ) {}

  async execute(input: SetBudgetLimitInput): Promise<SetBudgetLimitOutput> {
    const budget = await this.budgetRepository.findOwned(input.budgetId, input.userId);
    if (!budget) {
      throw new BudgetNotFoundError(input.budgetId);
    }

    const effectiveFromISO = toISODate(input.effectiveFrom);
    const startDateISO = toISODate(budget.startDate);

    if (!isPeriodStart(budget, effectiveFromISO)) {
      throw new InvalidPeriodStartError(effectiveFromISO);
    }
    if (effectiveFromISO < startDateISO) {
      throw new LimitBeforeStartDateError(effectiveFromISO, startDateISO);
    }
    if (budget.kind === 'once' && effectiveFromISO !== startDateISO) {
      throw new SinglePeriodLimitError(budget.id);
    }

    await this.budgetLimitRepository.append({
      budgetId: budget.id,
      effectiveFrom: input.effectiveFrom,
      amount: input.amount,
    });

    const limits = await this.budgetLimitRepository.findAllByBudgetId(budget.id);
    this.budgetMonitor.scheduleCheck(input.userId, budget.categoryId);
    return { budget, limits };
  }
}
