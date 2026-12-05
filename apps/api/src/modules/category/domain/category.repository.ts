import type { Category } from './category';

export abstract class CategoryRepository {
  abstract save(category: Category): Promise<Category>;
  abstract findByUserId(userId: string): Promise<Category[]>;
}
