import { z } from 'zod';

const LIST_LIMITS = {
  name: 60,
  icon: 16,
  color: 32,
  description: 200,
  assignBatch: 100,
  cursor: 200,
  email: 254,
  pageSize: 200,
} as const;

const DEFAULT_PAGE_SIZE = 50;

const listFields = {
  name: z.string().trim().min(1).max(LIST_LIMITS.name),
  icon: z.string().min(1).max(LIST_LIMITS.icon),
  color: z.string().min(1).max(LIST_LIMITS.color),
  description: z.string().trim().max(LIST_LIMITS.description).nullable().optional(),
};

const inviteRole = z.enum(['editor', 'viewer']);

export const createTransactionListSchema = z.object({ id: z.uuid(), ...listFields });

export const updateTransactionListSchema = z.object(listFields).partial();

export const assignTransactionListEntriesSchema = z.object({
  transactionIds: z.array(z.uuid()).min(1).max(LIST_LIMITS.assignBatch),
});

export const transactionListEntriesQuerySchema = z.object({
  cursor: z.string().max(LIST_LIMITS.cursor).optional(),
  limit: z.coerce.number().int().min(1).max(LIST_LIMITS.pageSize).default(DEFAULT_PAGE_SIZE),
});

export const createTransactionListInviteSchema = z.object({ role: inviteRole });

export const emailTransactionListInviteSchema = z.object({
  role: inviteRole,
  email: z.string().trim().toLowerCase().pipe(z.email().max(LIST_LIMITS.email)),
  locale: z.enum(['es', 'en']).default('es'),
});

export const updateTransactionListMemberSchema = z.object({ role: inviteRole });

export const transactionListInviteTokenSchema = z.string().min(16).max(LIST_LIMITS.cursor);

export type CreateTransactionListBody = z.infer<typeof createTransactionListSchema>;
export type UpdateTransactionListBody = z.infer<typeof updateTransactionListSchema>;
export type AssignTransactionListEntriesBody = z.infer<typeof assignTransactionListEntriesSchema>;
export type TransactionListEntriesQuery = z.infer<typeof transactionListEntriesQuerySchema>;
export type CreateTransactionListInviteBody = z.infer<typeof createTransactionListInviteSchema>;
export type EmailTransactionListInviteBody = z.infer<typeof emailTransactionListInviteSchema>;
export type UpdateTransactionListMemberBody = z.infer<typeof updateTransactionListMemberSchema>;
