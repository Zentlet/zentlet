import { z } from 'zod';

import { promptCategoriesSchema } from '../../../application/ai/prompt-categories';

export const suggestTransactionCategorySchema = z.object({
  description: z.string(),
  categories: promptCategoriesSchema,
});

export type SuggestTransactionCategoryBody = z.infer<typeof suggestTransactionCategorySchema>;
