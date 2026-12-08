import type { Category, CategoryIconSuggestion } from '../../domain/category';

export type CategoryResponse = {
  id: string;
  name: string;
  icon: string;
  color: string;
  description: string | null;
  aiSuggestions: CategoryIconSuggestion[] | null;
  userId: string;
  createdAt: string;
  updatedAt: string;
};

export function toCategoryResponse(category: Category): CategoryResponse {
  return {
    id: category.id,
    name: category.name,
    icon: category.icon,
    color: category.color,
    description: category.description,
    aiSuggestions: category.aiSuggestions,
    userId: category.userId,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
  };
}
