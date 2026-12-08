import { Injectable } from '@nestjs/common';

import type { AccountExportData, ExportedCategory, ExportedTransaction } from '../domain/account-export';
import { AccountExportRepository } from '../domain/account-export.repository';

type OwnedTransaction = { userId: string; transaction: ExportedTransaction };

type OwnedCategory = { userId: string; category: ExportedCategory };

@Injectable()
export class InMemoryAccountExportRepository extends AccountExportRepository {
  private readonly ownedTransactions: OwnedTransaction[] = [];
  private readonly ownedCategories: OwnedCategory[] = [];

  seedTransaction(userId: string, transaction: ExportedTransaction): void {
    this.ownedTransactions.push({ userId, transaction });
  }

  seedCategory(userId: string, category: ExportedCategory): void {
    this.ownedCategories.push({ userId, category });
  }

  async findByUserId(userId: string): Promise<AccountExportData> {
    const transactions = this.ownedTransactions
      .filter((owned) => owned.userId === userId)
      .map((owned) => owned.transaction)
      .sort((left, right) => right.transactionDate.getTime() - left.transactionDate.getTime());
    const categories = this.ownedCategories
      .filter((owned) => owned.userId === userId)
      .map((owned) => owned.category)
      .sort((left, right) => left.name.localeCompare(right.name));
    return { transactions, categories };
  }
}
