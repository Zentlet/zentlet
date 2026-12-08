import { Injectable } from '@nestjs/common';

import type { CategoryChanges } from '../../../domain/category';
import { CategoryNotFoundError } from '../../../domain/category.errors';
import { CategoryRepository } from '../../../domain/category.repository';
import { sanitizeCategorySuggestions } from '../../../domain/category-suggestions';
import type { UpdateCategoryInput } from './update-category.input';
import type { UpdateCategoryOutput } from './update-category.output';

function withSanitizedSuggestions({ aiSuggestions, ...fields }: CategoryChanges): CategoryChanges {
  if (aiSuggestions === undefined) {
    return fields;
  }
  return { ...fields, aiSuggestions: sanitizeCategorySuggestions(aiSuggestions) };
}

@Injectable()
export class UpdateCategoryUseCase {
  constructor(private readonly categoryRepository: CategoryRepository) {}

  async execute(input: UpdateCategoryInput): Promise<UpdateCategoryOutput> {
    const updated = await this.categoryRepository.updateOwned(
      input.id,
      input.userId,
      withSanitizedSuggestions(input.changes),
    );
    if (!updated) {
      throw new CategoryNotFoundError(input.id);
    }
    return { category: updated };
  }
}
