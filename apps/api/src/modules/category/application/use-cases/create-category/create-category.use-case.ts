import { Injectable } from '@nestjs/common';

import { type Category, MAX_CATEGORIES_PER_USER } from '../../../domain/category';
import { CategoryIdTakenError, CategoryLimitReachedError } from '../../../domain/category.errors';
import { CategoryRepository } from '../../../domain/category.repository';
import { sanitizeCategorySuggestions } from '../../../domain/category-suggestions';
import type { CreateCategoryInput } from './create-category.input';
import type { CreateCategoryOutput } from './create-category.output';

@Injectable()
export class CreateCategoryUseCase {
  constructor(private readonly categoryRepository: CategoryRepository) {}

  async execute(input: CreateCategoryInput): Promise<CreateCategoryOutput> {
    const existing = await this.categoryRepository.findById(input.id);
    if (existing) {
      if (existing.userId !== input.userId) {
        throw new CategoryIdTakenError(input.id);
      }
      return { category: existing, created: false };
    }

    const ownedCount = await this.categoryRepository.countOwned(input.userId);
    if (ownedCount >= MAX_CATEGORIES_PER_USER) {
      throw new CategoryLimitReachedError(MAX_CATEGORIES_PER_USER);
    }

    const now = new Date();
    const draft: Category = {
      id: input.id,
      userId: input.userId,
      name: input.name,
      icon: input.icon,
      color: input.color,
      description: input.description ?? null,
      aiSuggestions: sanitizeCategorySuggestions(input.aiSuggestions),
      createdAt: now,
      updatedAt: now,
    };

    const created = await this.categoryRepository.create(draft);
    if (created !== 'id_taken') {
      return { category: created, created: true };
    }

    return this.recoverFromLostIdRace(input.id, input.userId);
  }

  private async recoverFromLostIdRace(id: string, userId: string): Promise<CreateCategoryOutput> {
    const retried = await this.categoryRepository.findOwned(id, userId);
    if (!retried) {
      throw new CategoryIdTakenError(id);
    }
    return { category: retried, created: false };
  }
}
