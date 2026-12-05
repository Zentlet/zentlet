import { Module } from '@nestjs/common';
import { CreateCategoryUseCase } from './application/use-cases/create-category/create-category.use-case';
import { ListCategoriesUseCase } from './application/use-cases/list-categories/list-categories.use-case';
import { CategoryRepository } from './domain/category.repository';
import { PrismaCategoryRepository } from './infrastructure/prisma-category.repository';

@Module({
  providers: [
    CreateCategoryUseCase,
    ListCategoriesUseCase,
    { provide: CategoryRepository, useClass: PrismaCategoryRepository },
  ],
  exports: [CreateCategoryUseCase, ListCategoriesUseCase],
})
export class CategoryModule {}
