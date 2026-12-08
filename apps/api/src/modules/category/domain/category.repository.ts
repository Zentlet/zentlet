import type { Category, CategoryChanges } from './category';

export abstract class CategoryRepository {
  abstract findByUserId(userId: string): Promise<Category[]>;
  abstract findById(id: string): Promise<Category | null>;
  abstract findOwned(id: string, userId: string): Promise<Category | null>;
  abstract countOwned(userId: string): Promise<number>;
  abstract create(category: Category): Promise<Category | 'id_taken'>;
  abstract updateOwned(id: string, userId: string, changes: CategoryChanges): Promise<Category | null>;
  abstract deleteOwned(id: string, userId: string): Promise<'deleted' | 'not_found' | 'has_transactions'>;
}
