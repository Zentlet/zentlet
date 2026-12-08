import type { CategoryIconSuggestion } from '../../../domain/category';

export type CreateCategoryInput = {
  id: string;
  userId: string;
  name: string;
  icon: string;
  color: string;
  description?: string | null;
  aiSuggestions?: CategoryIconSuggestion[] | null;
};
