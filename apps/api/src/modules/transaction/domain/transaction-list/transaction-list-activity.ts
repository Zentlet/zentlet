import type { TransactionType } from '../transaction/transaction';
import type { TransactionList, TransactionListRole } from './transaction-list';

export type TransactionListTotals = {
  count: number;
  expenseTotal: number;
  incomeTotal: number;
};

export type TransactionListOverview = TransactionList &
  TransactionListTotals & {
    role: TransactionListRole;
    memberCount: number;
  };

export type TransactionListCategoryTotal = {
  id: string;
  name: string;
  icon: string;
  color: string;
  expense: number;
  income: number;
};

export type TransactionListMemberTotal = {
  userId: string;
  name: string;
  image: string | null;
  role: TransactionListRole;
  expense: number;
  income: number;
  count: number;
};

export type TransactionListBreakdown = TransactionListTotals & {
  memberCount: number;
  byCategory: TransactionListCategoryTotal[];
  members: TransactionListMemberTotal[];
};

export type TransactionListEntryCategory = {
  id: string;
  name: string;
  icon: string;
  color: string;
};

export type TransactionListEntry = {
  id: string;
  userId: string;
  description: string | null;
  amount: number;
  type: TransactionType;
  categoryId: string;
  transactionDate: Date;
  createdAt: Date;
  category: TransactionListEntryCategory;
};
