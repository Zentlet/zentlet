import { Injectable } from '@nestjs/common';

import { CategoryOwnershipChecker } from '../../domain/category-ownership/category-ownership-checker';

@Injectable()
export class InMemoryCategoryOwnershipChecker extends CategoryOwnershipChecker {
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
