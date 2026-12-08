export const MAX_CATEGORIES_PER_USER = 200;

export type CategoryIconSuggestion = {
  icon: string;
  color: string;
};

export type Category = {
  id: string;
  userId: string;
  name: string;
  icon: string;
  color: string;
  description: string | null;
  aiSuggestions: CategoryIconSuggestion[] | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CategoryChanges = Partial<Pick<Category, 'name' | 'icon' | 'color' | 'description' | 'aiSuggestions'>>;
