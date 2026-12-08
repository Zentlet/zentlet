import { beforeEach, describe, expect, it } from 'vitest';

import type { Category } from '../../../domain/category';
import { CategoryNotFoundError } from '../../../domain/category.errors';
import { InMemoryCategoryRepository } from '../../../infrastructure/in-memory-category.repository';
import { UpdateCategoryUseCase } from './update-category.use-case';

const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');

const PET: Category = {
  id: 'cat-1',
  userId: 'user-1',
  name: 'Pet',
  icon: '🐶',
  color: '#CFE3F7',
  description: 'Food and vet',
  aiSuggestions: [{ icon: '🐱', color: '#FDDCC4' }],
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
};

describe('UpdateCategoryUseCase', () => {
  let repository: InMemoryCategoryRepository;
  let updateCategory: UpdateCategoryUseCase;

  beforeEach(async () => {
    repository = new InMemoryCategoryRepository();
    updateCategory = new UpdateCategoryUseCase(repository);
    await repository.create(PET);
  });

  it('changes only the given fields and leaves ai suggestions untouched when absent', async () => {
    const { category } = await updateCategory.execute({ id: 'cat-1', userId: 'user-1', changes: { name: 'Pets' } });

    expect(category).toMatchObject({ ...PET, name: 'Pets', updatedAt: expect.any(Date) });
    expect(await repository.findById('cat-1')).toEqual(category);
  });

  it('replaces ai suggestions with their sanitized version', async () => {
    const { category } = await updateCategory.execute({
      id: 'cat-1',
      userId: 'user-1',
      changes: {
        aiSuggestions: [
          { icon: '🐶', color: '#CFE3F7' },
          { icon: '🐶', color: '#FDDCC4' },
        ],
      },
    });

    expect(category.aiSuggestions).toEqual([{ icon: '🐶', color: '#CFE3F7' }]);
  });

  it('clears ai suggestions and description when they are sent as null', async () => {
    const { category } = await updateCategory.execute({
      id: 'cat-1',
      userId: 'user-1',
      changes: { aiSuggestions: null, description: null },
    });

    expect(category).toMatchObject({ aiSuggestions: null, description: null });
  });

  it('rejects a category that does not exist', async () => {
    await expect(
      updateCategory.execute({ id: 'missing', userId: 'user-1', changes: { name: 'Pets' } }),
    ).rejects.toBeInstanceOf(CategoryNotFoundError);
  });

  it('rejects a category owned by another user and leaves it unchanged', async () => {
    await expect(
      updateCategory.execute({ id: 'cat-1', userId: 'user-2', changes: { name: 'Hijacked' } }),
    ).rejects.toBeInstanceOf(CategoryNotFoundError);

    expect(await repository.findById('cat-1')).toEqual(PET);
  });
});
