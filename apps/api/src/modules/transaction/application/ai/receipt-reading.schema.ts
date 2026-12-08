import { z } from 'zod';

import { promptCategoriesSchema } from './prompt-categories';

export const RECEIPT_IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
export const RECEIPT_IMAGE_MAX_BYTES = 900_000;

export const receiptReadingInputSchema = z.object({
  categories: promptCategoriesSchema,
  today: z.iso.date(),
});

export const receiptExtractionSchema = z.object({
  isReceipt: z.boolean(),
  amount: z.number().nullable(),
  currency: z.string().nullable(),
  date: z.string().nullable(),
  summary: z.string(),
  description: z.string(),
  categoryId: z.string().nullable(),
  type: z.enum(['expense', 'income']),
});

export type ReceiptExtraction = z.infer<typeof receiptExtractionSchema>;
