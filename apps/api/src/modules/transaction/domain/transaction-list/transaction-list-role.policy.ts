import type { TransactionListRole } from './transaction-list';

const CONTRIBUTOR_ROLES: readonly TransactionListRole[] = ['owner', 'editor'];

export function canManage(role: TransactionListRole): boolean {
  return role === 'owner';
}

export function canContribute(role: TransactionListRole): boolean {
  return CONTRIBUTOR_ROLES.includes(role);
}

export function canRemoveEntry(role: TransactionListRole, isAuthor: boolean): boolean {
  return canManage(role) || isAuthor;
}
