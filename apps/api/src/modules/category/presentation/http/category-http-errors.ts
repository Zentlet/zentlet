import { HttpException, HttpStatus } from '@nestjs/common';

import {
  CategoryHasTransactionsError,
  CategoryIdTakenError,
  CategoryLimitReachedError,
  CategoryNotFoundError,
} from '../../domain/category.errors';

export function rethrowAsCategoryHttpException(error: unknown): never {
  if (error instanceof CategoryNotFoundError) {
    throw new HttpException({ message: 'Category not found' }, HttpStatus.NOT_FOUND);
  }
  if (error instanceof CategoryIdTakenError) {
    throw new HttpException({ message: 'Category id already in use' }, HttpStatus.CONFLICT);
  }
  if (error instanceof CategoryLimitReachedError) {
    throw new HttpException({ message: 'Category limit reached' }, HttpStatus.UNPROCESSABLE_ENTITY);
  }
  if (error instanceof CategoryHasTransactionsError) {
    throw new HttpException({ message: 'Category has transactions' }, HttpStatus.CONFLICT);
  }
  throw error;
}
