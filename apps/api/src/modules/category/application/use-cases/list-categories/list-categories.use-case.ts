import { Injectable } from '@nestjs/common';
import type { Category } from '../../../domain/category';
import { CategoryRepository } from '../../../domain/category.repository';
import type { ListCategoriesInput } from './list-categories.input';

@Injectable()
export class ListCategoriesUseCase {
  constructor(private readonly categoryRepository: CategoryRepository) {}

  async execute(input: ListCategoriesInput): Promise<Category[]> {
    return this.categoryRepository.findByUserId(input.userId);
  }
}
