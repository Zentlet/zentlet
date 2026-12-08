import { z } from 'zod';

const CATEGORY_LIMITS = {
  name: 60,
  icon: 16,
  color: 32,
  description: 200,
  aiSuggestions: 4,
} as const;

const aiSuggestionSchema = z.object({
  icon: z.string().max(CATEGORY_LIMITS.icon),
  color: z.string().max(CATEGORY_LIMITS.color),
});

const categoryFields = {
  name: z.string().trim().min(1).max(CATEGORY_LIMITS.name),
  icon: z.string().min(1).max(CATEGORY_LIMITS.icon),
  color: z.string().min(1).max(CATEGORY_LIMITS.color),
  description: z.string().max(CATEGORY_LIMITS.description).nullable().optional(),
  aiSuggestions: z.array(aiSuggestionSchema).max(CATEGORY_LIMITS.aiSuggestions).nullable().optional(),
};

export const createCategorySchema = z.object({ id: z.uuid(), ...categoryFields });

export const updateCategorySchema = z.object(categoryFields).partial();

export type CreateCategoryBody = z.infer<typeof createCategorySchema>;
export type UpdateCategoryBody = z.infer<typeof updateCategorySchema>;
