import { Injectable } from '@nestjs/common';

import { BudgetRepository } from '../../../domain/budget/budget.repository';
import { BudgetLimitRepository } from '../../../domain/budget-limit/budget-limit.repository';
import type { ListBudgetsInput } from './list-budgets.input';
import type { ListBudgetsOutput } from './list-budgets.output';

@Injectable()
export class ListBudgetsUseCase {
  constructor(
    private readonly budgetRepository: BudgetRepository,
    private readonly budgetLimitRepository: BudgetLimitRepository,
  ) {}

  async execute(input: ListBudgetsInput): Promise<ListBudgetsOutput> {
    const budgets = await this.budgetRepository.findAllOwnedOldestFirst(input.userId);
    if (budgets.length === 0) {
      return { budgets: [] };
    }

    const limits = await this.budgetLimitRepository.findAllByBudgetIds(budgets.map((budget) => budget.id));
    return {
      budgets: budgets.map((budget) => ({
        budget,
        limits: limits.filter((limit) => limit.budgetId === budget.id),
      })),
    };
  }
}
