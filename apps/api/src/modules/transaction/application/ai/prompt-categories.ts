import { z } from 'zod';

const PROMPT_CATEGORY_LIMITS = {
  categories: 200,
  id: 64,
  name: 60,
} as const;

const MAX_PROMPT_CATEGORIES = 60;
const MAX_PROMPT_CATEGORY_NAME_LENGTH = 40;

export const promptCategoriesSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(PROMPT_CATEGORY_LIMITS.id),
      name: z.string().max(PROMPT_CATEGORY_LIMITS.name),
    }),
  )
  .max(PROMPT_CATEGORY_LIMITS.categories);

export type PromptCategory = z.infer<typeof promptCategoriesSchema>[number];

export function formatPromptCategories(categories: readonly PromptCategory[]): string {
  return categories
    .slice(0, MAX_PROMPT_CATEGORIES)
    .map(({ id, name }) => `- ${id}: ${name.slice(0, MAX_PROMPT_CATEGORY_NAME_LENGTH)}`)
    .join('\n');
}
