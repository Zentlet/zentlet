import { z } from 'zod';

export const generateCategoryStylesSchema = z.object({
  prompt: z.string().trim().min(1, 'Empty prompt'),
});

export type GenerateCategoryStylesBody = z.infer<typeof generateCategoryStylesSchema>;
