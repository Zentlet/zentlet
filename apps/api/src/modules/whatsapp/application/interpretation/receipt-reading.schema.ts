import { z } from 'zod';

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
