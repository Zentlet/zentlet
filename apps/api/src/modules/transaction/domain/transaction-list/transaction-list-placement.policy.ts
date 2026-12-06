import type { ListMembership, TransactionList, TransactionListRole } from './transaction-list';

const CONTRIBUTOR_ROLES: readonly TransactionListRole[] = ['owner', 'editor'];

export function canUseRequestedList(
  membership: ListMembership | null,
  privateList: TransactionList,
  userId: string,
): boolean {
  if (!membership) {
    return false;
  }
  if (membership.list.archivedAt) {
    return false;
  }
  if (!CONTRIBUTOR_ROLES.includes(membership.role)) {
    return false;
  }
  if (membership.list.privateOwnerId === userId) {
    return true;
  }

  return membership.list.currency === privateList.currency;
}
