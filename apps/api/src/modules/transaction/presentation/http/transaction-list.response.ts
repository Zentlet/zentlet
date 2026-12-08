import type { TransactionType } from '../../domain/transaction/transaction';
import type { TransactionList, TransactionListRole } from '../../domain/transaction-list/transaction-list';
import type {
  TransactionListBreakdown,
  TransactionListCategoryTotal,
  TransactionListEntry,
  TransactionListEntryCategory,
  TransactionListMemberTotal,
  TransactionListOverview,
} from '../../domain/transaction-list/transaction-list-activity';
import type {
  TransactionListInvite,
  TransactionListInvitePreview,
  TransactionListInviteRole,
} from '../../domain/transaction-list-invite/transaction-list-invite';
import { toIsoDate } from './iso-date';

export type TransactionListResponse = {
  id: string;
  name: string;
  icon: string;
  color: string;
  description: string | null;
  currency: string;
  role: TransactionListRole;
  memberCount: number;
  isPrivate: boolean;
  count: number;
  expenseTotal: number;
  incomeTotal: number;
};

export type TransactionListDetailResponse = TransactionListResponse & {
  byCategory: TransactionListCategoryTotal[];
  members: TransactionListMemberTotal[];
};

export type TransactionListEntryResponse = {
  id: string;
  description: string;
  amount: number;
  type: TransactionType;
  categoryId: string;
  transactionDate: string;
  authorId: string;
  category: TransactionListEntryCategory;
};

export type TransactionListEntryPageResponse = {
  items: TransactionListEntryResponse[];
  nextCursor: string | null;
};

export type TransactionListInviteResponse = {
  id: string;
  role: TransactionListInviteRole;
  email: string | null;
  expiresAt: string;
  createdAt: string;
};

export type CreatedTransactionListInviteResponse = TransactionListInviteResponse & {
  token: string;
};

export type TransactionListInvitePreviewResponse = {
  listId: string;
  name: string;
  icon: string;
  color: string;
  currency: string;
  ownerName: string;
  memberCount: number;
  role: TransactionListInviteRole;
  isMember: boolean;
};

export function toTransactionListResponse(list: TransactionListOverview): TransactionListResponse {
  return {
    id: list.id,
    name: list.name,
    icon: list.icon,
    color: list.color,
    description: list.description,
    currency: list.currency,
    role: list.role,
    memberCount: list.memberCount,
    isPrivate: list.privateOwnerId !== null,
    count: list.count,
    expenseTotal: list.expenseTotal,
    incomeTotal: list.incomeTotal,
  };
}

export function toTransactionListDetailResponse(
  list: TransactionList,
  role: TransactionListRole,
  breakdown: TransactionListBreakdown,
): TransactionListDetailResponse {
  return {
    ...toTransactionListResponse({ ...list, ...breakdown, role }),
    byCategory: breakdown.byCategory,
    members: breakdown.members,
  };
}

export function toTransactionListEntryResponse(entry: TransactionListEntry): TransactionListEntryResponse {
  return {
    id: entry.id,
    description: entry.description ?? '',
    amount: entry.amount,
    type: entry.type,
    categoryId: entry.categoryId,
    transactionDate: toIsoDate(entry.transactionDate),
    authorId: entry.userId,
    category: entry.category,
  };
}

export function toTransactionListInviteResponse(invite: TransactionListInvite): TransactionListInviteResponse {
  return {
    id: invite.id,
    role: invite.role,
    email: invite.email,
    expiresAt: invite.expiresAt.toISOString(),
    createdAt: invite.createdAt.toISOString(),
  };
}

export function toTransactionListInvitePreviewResponse(
  invite: TransactionListInvitePreview,
  isMember: boolean,
): TransactionListInvitePreviewResponse {
  return {
    listId: invite.list.id,
    name: invite.list.name,
    icon: invite.list.icon,
    color: invite.list.color,
    currency: invite.list.currency,
    ownerName: invite.list.ownerName,
    memberCount: invite.list.memberCount,
    role: invite.role,
    isMember,
  };
}
