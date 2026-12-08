import { z } from 'zod';

import { isoDateSchema } from './iso-date.schema';

const MAX_TEXT_LENGTH = 200;
const MAX_AMOUNT = 9_999_999_999;
const CENT = 0.01;
const MAX_CATEGORY_ID_LENGTH = 64;
const MAX_SUMMARY_IDS = 100;
const MAX_SEARCH_LENGTH = 60;
const MAX_CURSOR_LENGTH = 200;
const MAX_PAGE_SIZE = 500;
const DEFAULT_PAGE_SIZE = 200;
const RECURRENCE_FREQUENCIES = ['WEEKLY', 'MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL'] as const;

const transactionFields = {
  description: z.string().trim().max(MAX_TEXT_LENGTH),
  amount: z.number().positive().multipleOf(CENT).max(MAX_AMOUNT),
  type: z.enum(['expense', 'income']),
  categoryId: z.string().min(1).max(MAX_CATEGORY_ID_LENGTH),
  transactionDate: isoDateSchema,
  reference: z.string().max(MAX_TEXT_LENGTH).nullable().optional(),
};

export const createTransactionSchema = z.object({
  id: z.uuid(),
  ...transactionFields,
  recurrence: z.enum(RECURRENCE_FREQUENCIES).optional(),
  listId: z.uuid().nullable().optional(),
});

export const updateTransactionSchema = z.object(transactionFields).partial();

const summaryFields = { from: isoDateSchema.optional(), to: isoDateSchema.optional(), listId: z.uuid().optional() };

export const transactionSummaryQuerySchema = z.object({
  ...summaryFields,
  ids: z
    .string()
    .optional()
    .transform((value) => (value ? value.split(',') : []))
    .pipe(z.array(z.uuid()).max(MAX_SUMMARY_IDS)),
});

export const transactionListQuerySchema = z.object({
  ...summaryFields,
  type: transactionFields.type.optional(),
  categoryId: transactionFields.categoryId.optional(),
  q: z.string().trim().max(MAX_SEARCH_LENGTH).optional(),
  cursor: z.string().max(MAX_CURSOR_LENGTH).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

export type CreateTransactionBody = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionBody = z.infer<typeof updateTransactionSchema>;
export type TransactionListQuery = z.infer<typeof transactionListQuerySchema>;
export type TransactionSummaryQuery = z.infer<typeof transactionSummaryQuerySchema>;
