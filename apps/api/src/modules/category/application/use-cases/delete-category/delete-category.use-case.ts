import { Injectable } from '@nestjs/common';

import { CategoryHasTransactionsError, CategoryNotFoundError } from '../../../domain/category.errors';
import { CategoryRepository } from '../../../domain/category.repository';
import type { DeleteCategoryInput } from './delete-category.input';

@Injectable()
export class DeleteCategoryUseCase {
  constructor(private readonly categoryRepository: CategoryRepository) {}

  async execute(input: DeleteCategoryInput): Promise<void> {
    const outcome = await this.categoryRepository.deleteOwned(input.id, input.userId);
    if (outcome === 'not_found') {
      throw new CategoryNotFoundError(input.id);
    }
    if (outcome === 'has_transactions') {
      throw new CategoryHasTransactionsError(input.id);
    }
  }
}
