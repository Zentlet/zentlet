import { Injectable } from '@nestjs/common';

import { CategoryOwnershipPort } from '../../domain/category-ownership.port';

@Injectable()
export class InMemoryCategoryOwnershipAdapter extends CategoryOwnershipPort {
  private readonly ownedCategoryKeys = new Set<string>();

  async belongsToUser(categoryId: string, userId: string): Promise<boolean> {
    return this.ownedCategoryKeys.has(this.keyFor(categoryId, userId));
  }

  seedOwnedCategory(categoryId: string, userId: string): void {
    this.ownedCategoryKeys.add(this.keyFor(categoryId, userId));
  }

  private keyFor(categoryId: string, userId: string): string {
    return `${userId}:${categoryId}`;
  }
}
