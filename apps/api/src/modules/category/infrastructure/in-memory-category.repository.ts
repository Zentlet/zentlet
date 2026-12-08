import { Injectable } from '@nestjs/common';

import type { Category, CategoryChanges } from '../domain/category';
import { CategoryRepository } from '../domain/category.repository';

@Injectable()
export class InMemoryCategoryRepository extends CategoryRepository {
  private readonly categories = new Map<string, Category>();
  private readonly categoryIdsReferencedByTransactions = new Set<string>();

  referenceFromTransaction(categoryId: string): void {
    this.categoryIdsReferencedByTransactions.add(categoryId);
  }

  async findByUserId(userId: string): Promise<Category[]> {
    return [...this.categories.values()]
      .filter((category) => category.userId === userId)
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
  }

  async findById(id: string): Promise<Category | null> {
    return this.categories.get(id) ?? null;
  }

  async findOwned(id: string, userId: string): Promise<Category | null> {
    const category = this.categories.get(id);
    if (!category || category.userId !== userId) {
      return null;
    }
    return category;
  }

  async countOwned(userId: string): Promise<number> {
    return (await this.findByUserId(userId)).length;
  }

  async create(category: Category): Promise<Category | 'id_taken'> {
    if (this.categories.has(category.id)) {
      return 'id_taken';
    }
    this.categories.set(category.id, category);
    return category;
  }

  async updateOwned(id: string, userId: string, changes: CategoryChanges): Promise<Category | null> {
    const existing = await this.findOwned(id, userId);
    if (!existing) {
      return null;
    }
    const updated: Category = { ...existing, ...changes, updatedAt: new Date() };
    this.categories.set(id, updated);
    return updated;
  }

  async deleteOwned(id: string, userId: string): Promise<'deleted' | 'not_found' | 'has_transactions'> {
    const existing = await this.findOwned(id, userId);
    if (!existing) {
      return 'not_found';
    }
    if (this.categoryIdsReferencedByTransactions.has(id)) {
      return 'has_transactions';
    }
    this.categories.delete(id);
    return 'deleted';
  }
}
