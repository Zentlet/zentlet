import { Module } from '@nestjs/common';

import { CreateCategoryUseCase } from './application/use-cases/create-category/create-category.use-case';
import { DeleteCategoryUseCase } from './application/use-cases/delete-category/delete-category.use-case';
import { ListCategoriesUseCase } from './application/use-cases/list-categories/list-categories.use-case';
import { UpdateCategoryUseCase } from './application/use-cases/update-category/update-category.use-case';
import { CategoryRepository } from './domain/category.repository';
import { PrismaCategoryRepository } from './infrastructure/prisma-category.repository';
import { CategoryController } from './presentation/http/category.controller';

@Module({
  controllers: [CategoryController],
  providers: [
    CreateCategoryUseCase,
    ListCategoriesUseCase,
    UpdateCategoryUseCase,
    DeleteCategoryUseCase,
    { provide: CategoryRepository, useClass: PrismaCategoryRepository },
  ],
  exports: [ListCategoriesUseCase],
})
export class CategoryModule {}
