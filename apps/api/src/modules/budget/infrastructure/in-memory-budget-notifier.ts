import { type BudgetNotice, BudgetNotifier } from '../domain/budget-notifier';

export class InMemoryBudgetNotifier extends BudgetNotifier {
  readonly stored: BudgetNotice[] = [];

  async sentKeys(userId: string, dedupeKeyPrefix: string): Promise<string[]> {
    return this.stored
      .filter((notice) => notice.userId === userId && notice.dedupeKey.startsWith(dedupeKeyPrefix))
      .map((notice) => notice.dedupeKey);
  }

  async notify(notice: BudgetNotice): Promise<void> {
    const alreadyStored = this.stored.some(
      (stored) => stored.userId === notice.userId && stored.dedupeKey === notice.dedupeKey,
    );
    if (alreadyStored) {
      return;
    }
    this.stored.push(notice);
  }
}
