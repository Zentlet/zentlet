import { Injectable } from '@nestjs/common';

import { ListPlacementPort } from '../domain/list-placement.port';

@Injectable()
export class InMemoryListPlacementAdapter extends ListPlacementPort {
  private readonly acceptedListKeys = new Set<string>();

  async acceptsBudgetIn(listId: string, userId: string): Promise<boolean> {
    return this.acceptedListKeys.has(this.keyFor(listId, userId));
  }

  seedAcceptedList(listId: string, userId: string): void {
    this.acceptedListKeys.add(this.keyFor(listId, userId));
  }

  private keyFor(listId: string, userId: string): string {
    return `${userId}:${listId}`;
  }
}
