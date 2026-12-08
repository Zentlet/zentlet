import { z } from 'zod';

export const categoryStylesSchema = z.object({
  categories: z.array(z.object({ icon: z.string(), color: z.string() })),
});

export type CategoryStyles = z.infer<typeof categoryStylesSchema>;
