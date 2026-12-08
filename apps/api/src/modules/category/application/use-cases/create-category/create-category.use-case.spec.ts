import { describe, expect, it } from 'vitest';

import { type Category, MAX_CATEGORIES_PER_USER } from '../../../domain/category';
import { CategoryIdTakenError, CategoryLimitReachedError } from '../../../domain/category.errors';
import { InMemoryCategoryRepository } from '../../../infrastructure/in-memory-category.repository';
import { CreateCategoryUseCase } from './create-category.use-case';
import type { CreateCategoryInput } from './create-category.input';

const CATEGORY_ID = '5b3c1f8e-2d4a-4c6b-9e7f-1a2b3c4d5e6f';

function groceriesFor(userId: string, id = CATEGORY_ID): CreateCategoryInput {
  return { id, userId, name: 'Groceries', icon: '🛒', color: '#CFF0D6' };
}

class RepositoryWhoseReadMissesAConcurrentCreation extends InMemoryCategoryRepository {
  async findById(): Promise<Category | null> {
    return null;
  }
}

describe('CreateCategoryUseCase', () => {
  it('creates the category with the client id and reports it as created', async () => {
    const repository = new InMemoryCategoryRepository();

    const result = await new CreateCategoryUseCase(repository).execute(groceriesFor('user-1'));

    expect(result.created).toBe(true);
    expect(result.category).toMatchObject({
      id: CATEGORY_ID,
      userId: 'user-1',
      name: 'Groceries',
      icon: '🛒',
      color: '#CFF0D6',
      description: null,
      aiSuggestions: null,
    });
    expect(await repository.findById(CATEGORY_ID)).toEqual(result.category);
  });

  it('stores only the valid, distinct ai suggestions', async () => {
    const repository = new InMemoryCategoryRepository();

    const { category } = await new CreateCategoryUseCase(repository).execute({
      ...groceriesFor('user-1'),
      aiSuggestions: [
        { icon: '🛒', color: '#CFF0D6' },
        { icon: '🛒', color: '#FDDCC4' },
        { icon: 'cart', color: '#CFF0D6' },
        { icon: '🥕', color: '#EEEEEE' },
      ],
    });

    expect(category.aiSuggestions).toEqual([{ icon: '🛒', color: '#CFF0D6' }]);
  });

  it('returns the existing category without creating it again when the same user retries the id', async () => {
    const repository = new InMemoryCategoryRepository();
    const createCategory = new CreateCategoryUseCase(repository);
    const first = await createCategory.execute(groceriesFor('user-1'));

    const retried = await createCategory.execute({ ...groceriesFor('user-1'), name: 'Renamed on retry' });

    expect(retried).toEqual({ category: first.category, created: false });
  });

  it('rejects an id that already belongs to another user', async () => {
    const repository = new InMemoryCategoryRepository();
    const createCategory = new CreateCategoryUseCase(repository);
    await createCategory.execute(groceriesFor('user-2'));

    await expect(createCategory.execute(groceriesFor('user-1'))).rejects.toBeInstanceOf(CategoryIdTakenError);
  });

  it('rejects a new category once the user owns the maximum allowed', async () => {
    const repository = new InMemoryCategoryRepository();
    const createCategory = new CreateCategoryUseCase(repository);
    for (let index = 0; index < MAX_CATEGORIES_PER_USER; index++) {
      await createCategory.execute(groceriesFor('user-1', `owned-${index}`));
    }

    await expect(createCategory.execute(groceriesFor('user-1'))).rejects.toBeInstanceOf(CategoryLimitReachedError);
  });

  it('returns the concurrently created category of the same user as not created', async () => {
    const repository = new RepositoryWhoseReadMissesAConcurrentCreation();
    const now = new Date();
    const winner: Category = { ...groceriesFor('user-1'), description: null, aiSuggestions: null, createdAt: now, updatedAt: now };
    await repository.create(winner);

    const result = await new CreateCategoryUseCase(repository).execute(groceriesFor('user-1'));

    expect(result).toEqual({ category: winner, created: false });
  });

  it('rejects the id when another user won the concurrent creation', async () => {
    const repository = new RepositoryWhoseReadMissesAConcurrentCreation();
    const now = new Date();
    await repository.create({ ...groceriesFor('user-2'), description: null, aiSuggestions: null, createdAt: now, updatedAt: now });

    await expect(new CreateCategoryUseCase(repository).execute(groceriesFor('user-1'))).rejects.toBeInstanceOf(
      CategoryIdTakenError,
    );
  });
});
