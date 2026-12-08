import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Res } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { Response } from 'express';

import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { CreateCategoryUseCase } from '../../application/use-cases/create-category/create-category.use-case';
import { DeleteCategoryUseCase } from '../../application/use-cases/delete-category/delete-category.use-case';
import { ListCategoriesUseCase } from '../../application/use-cases/list-categories/list-categories.use-case';
import { UpdateCategoryUseCase } from '../../application/use-cases/update-category/update-category.use-case';
import { rethrowAsCategoryHttpException } from './category-http-errors';
import { type CategoryResponse, toCategoryResponse } from './category.response';
import {
  type CreateCategoryBody,
  createCategorySchema,
  type UpdateCategoryBody,
  updateCategorySchema,
} from './schemas/category.schema';

@Controller('api/category')
export class CategoryController {
  constructor(
    private readonly listCategories: ListCategoriesUseCase,
    private readonly createCategory: CreateCategoryUseCase,
    private readonly updateCategory: UpdateCategoryUseCase,
    private readonly deleteCategory: DeleteCategoryUseCase,
  ) {}

  @Get()
  async list(@CurrentUser() user: User): Promise<CategoryResponse[]> {
    const categories = await this.listCategories.execute({ userId: user.id });
    return categories.map(toCategoryResponse);
  }

  @Post()
  async create(
    @CurrentUser() user: User,
    @Body(new UnprocessableEntitySchemaPipe(createCategorySchema, 'Invalid body')) body: CreateCategoryBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CategoryResponse> {
    const { category, created } = await this.createCategory
      .execute({ ...body, userId: user.id })
      .catch(rethrowAsCategoryHttpException);
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return toCategoryResponse(category);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body(new UnprocessableEntitySchemaPipe(updateCategorySchema, 'Invalid body')) body: UpdateCategoryBody,
  ): Promise<CategoryResponse> {
    const { category } = await this.updateCategory
      .execute({ id, userId: user.id, changes: body })
      .catch(rethrowAsCategoryHttpException);
    return toCategoryResponse(category);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    await this.deleteCategory.execute({ id, userId: user.id }).catch(rethrowAsCategoryHttpException);
  }
}
