import { describe, expect, it } from 'vitest';

import type { Category } from '../../../domain/category';
import { InMemoryCategoryRepository } from '../../../infrastructure/in-memory-category.repository';
import { ListCategoriesUseCase } from './list-categories.use-case';

function categoryOf(userId: string, id: string, createdAt: Date): Category {
  return { id, userId, name: id, icon: '🏠', color: '#CFE3F7', description: null, aiSuggestions: null, createdAt, updatedAt: createdAt };
}

describe('ListCategoriesUseCase', () => {
  it('returns only the categories owned by the given user, newest first', async () => {
    const repository = new InMemoryCategoryRepository();
    const older = categoryOf('user-1', 'rent', new Date('2026-01-01T00:00:00.000Z'));
    const newer = categoryOf('user-1', 'food', new Date('2026-02-01T00:00:00.000Z'));
    await repository.create(older);
    await repository.create(newer);
    await repository.create(categoryOf('user-2', 'travel', new Date('2026-03-01T00:00:00.000Z')));

    expect(await new ListCategoriesUseCase(repository).execute({ userId: 'user-1' })).toEqual([newer, older]);
  });
});
