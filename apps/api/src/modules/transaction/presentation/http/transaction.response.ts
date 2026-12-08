import type { Transaction, TransactionType } from '../../domain/transaction/transaction';
import { toIsoDate } from './iso-date';

export type TransactionResponse = {
  id: string;
  description: string;
  amount: number;
  type: TransactionType;
  categoryId: string;
  transactionDate: string;
  reference: string | null;
  recurringTransactionId: string | null;
  listId: string | null;
};

export type TransactionPageResponse = {
  items: TransactionResponse[];
  nextCursor: string | null;
};

export function toTransactionResponse(transaction: Transaction): TransactionResponse {
  return {
    id: transaction.id,
    description: transaction.description ?? '',
    amount: transaction.amount,
    type: transaction.type,
    categoryId: transaction.categoryId,
    transactionDate: toIsoDate(transaction.transactionDate),
    reference: transaction.reference,
    recurringTransactionId: transaction.recurringTransactionId,
    listId: transaction.listId,
  };
}
