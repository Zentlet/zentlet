import type { TransactionListMember } from './transaction-list-member';

const SUCCESSION_ORDER = ['editor', 'viewer'];

function bySuccessionPriority(
  a: TransactionListMember,
  b: TransactionListMember,
): number {
  const roleDifference =
    SUCCESSION_ORDER.indexOf(a.role) - SUCCESSION_ORDER.indexOf(b.role);
  if (roleDifference !== 0) return roleDifference;
  return a.joinedAt.getTime() - b.joinedAt.getTime();
}

/** Editors before viewers, the longest-standing member first; `null` when nobody else is left. */
export function pickSuccessor(
  members: TransactionListMember[],
  ownerId: string,
): TransactionListMember | null {
  const [successor] = members
    .filter((member) => member.userId !== ownerId && member.role !== 'owner')
    .sort(bySuccessionPriority);
  return successor ?? null;
}
