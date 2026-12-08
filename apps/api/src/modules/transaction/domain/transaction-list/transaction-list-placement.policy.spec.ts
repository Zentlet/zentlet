import { describe, expect, it } from 'vitest';
import type { ListMembership, TransactionList } from './transaction-list';
import { canUseRequestedList } from './transaction-list-placement.policy';

const USER_ID = 'user-1';

const privateList: TransactionList = {
  id: 'private-list',
  ownerId: USER_ID,
  privateOwnerId: USER_ID,
  currency: 'PEN',
  name: 'Private',
  icon: '🔒',
  color: '#000',
  description: null,
};

function membership(overrides: Partial<ListMembership['list']> & { role?: ListMembership['role'] } = {}): ListMembership {
  return {
    role: overrides.role ?? 'editor',
    list: {
      currency: overrides.currency ?? 'PEN',
      privateOwnerId: overrides.privateOwnerId ?? null,
      archivedAt: overrides.archivedAt ?? null,
    },
  };
}

describe('canUseRequestedList', () => {
  it('rejects when the caller has no membership on the requested list', () => {
    expect(canUseRequestedList(null, privateList, USER_ID)).toBe(false);
  });

  it('rejects an archived list', () => {
    expect(canUseRequestedList(membership({ archivedAt: new Date() }), privateList, USER_ID)).toBe(false);
  });

  it('rejects a viewer', () => {
    expect(canUseRequestedList(membership({ role: 'viewer' }), privateList, USER_ID)).toBe(false);
  });

  it('accepts the caller on their own private list regardless of currency', () => {
    const own = membership({ role: 'owner', privateOwnerId: USER_ID, currency: 'USD' });
    expect(canUseRequestedList(own, privateList, USER_ID)).toBe(true);
  });

  it('accepts an editor when the shared list currency matches the private list', () => {
    expect(canUseRequestedList(membership({ role: 'editor', currency: 'PEN' }), privateList, USER_ID)).toBe(true);
  });

  it('rejects an editor when the shared list currency does not match the private list', () => {
    expect(canUseRequestedList(membership({ role: 'editor', currency: 'USD' }), privateList, USER_ID)).toBe(false);
  });
});
