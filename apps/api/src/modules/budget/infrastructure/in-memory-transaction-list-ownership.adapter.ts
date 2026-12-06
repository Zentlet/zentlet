import { Injectable } from '@nestjs/common';

import { TransactionListOwnershipPort } from '../domain/transaction-list-ownership.port';

@Injectable()
export class InMemoryTransactionListOwnershipAdapter extends TransactionListOwnershipPort {
  private readonly ownedListKeys = new Set<string>();

  async belongsToUser(listId: string, userId: string): Promise<boolean> {
    return this.ownedListKeys.has(this.keyFor(listId, userId));
  }

  seedOwnedList(listId: string, userId: string): void {
    this.ownedListKeys.add(this.keyFor(listId, userId));
  }

  private keyFor(listId: string, userId: string): string {
    return `${userId}:${listId}`;
  }
}
