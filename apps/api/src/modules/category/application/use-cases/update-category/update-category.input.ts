import type { CategoryChanges } from '../../../domain/category';

export type UpdateCategoryInput = {
  id: string;
  userId: string;
  changes: CategoryChanges;
};
