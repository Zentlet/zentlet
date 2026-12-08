import type { Category } from '../../../domain/category';

export type CreateCategoryOutput = {
  category: Category;
  created: boolean;
};
