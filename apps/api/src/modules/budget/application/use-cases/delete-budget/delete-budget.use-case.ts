import { Injectable } from '@nestjs/common';

import { BudgetRepository } from '../../../domain/budget/budget.repository';
import { BudgetNotFoundError } from '../../../domain/budget.errors';
import type { DeleteBudgetInput } from './delete-budget.input';

@Injectable()
export class DeleteBudgetUseCase {
  constructor(private readonly budgetRepository: BudgetRepository) {}

  async execute(input: DeleteBudgetInput): Promise<void> {
    const result = await this.budgetRepository.deleteOwned(input.id, input.userId);
    if (result === 'not_found') {
      throw new BudgetNotFoundError(input.id);
    }
  }
}
