import { beforeEach, describe, expect, it } from 'vitest';

import type { Category } from '../../../domain/category';
import { CategoryHasTransactionsError, CategoryNotFoundError } from '../../../domain/category.errors';
import { InMemoryCategoryRepository } from '../../../infrastructure/in-memory-category.repository';
import { DeleteCategoryUseCase } from './delete-category.use-case';

const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');

const RENT: Category = {
  id: 'cat-1',
  userId: 'user-1',
  name: 'Rent',
  icon: '🏠',
  color: '#CFE3F7',
  description: null,
  aiSuggestions: null,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
};

describe('DeleteCategoryUseCase', () => {
  let repository: InMemoryCategoryRepository;
  let deleteCategory: DeleteCategoryUseCase;

  beforeEach(async () => {
    repository = new InMemoryCategoryRepository();
    deleteCategory = new DeleteCategoryUseCase(repository);
    await repository.create(RENT);
  });

  it('deletes a category owned by the user', async () => {
    await deleteCategory.execute({ id: 'cat-1', userId: 'user-1' });

    expect(await repository.findById('cat-1')).toBeNull();
  });

  it('rejects a category that does not exist', async () => {
    await expect(deleteCategory.execute({ id: 'missing', userId: 'user-1' })).rejects.toBeInstanceOf(CategoryNotFoundError);
  });

  it('rejects a category owned by another user and keeps it', async () => {
    await expect(deleteCategory.execute({ id: 'cat-1', userId: 'user-2' })).rejects.toBeInstanceOf(CategoryNotFoundError);

    expect(await repository.findById('cat-1')).toEqual(RENT);
  });

  it('rejects a category still referenced by transactions and keeps it', async () => {
    repository.referenceFromTransaction('cat-1');

    await expect(deleteCategory.execute({ id: 'cat-1', userId: 'user-1' })).rejects.toBeInstanceOf(
      CategoryHasTransactionsError,
    );

    expect(await repository.findById('cat-1')).toEqual(RENT);
  });
});
