import { Injectable } from '@nestjs/common';

import { FindDedupeKeysUseCase } from '../../notification/application/use-cases/find-dedupe-keys/find-dedupe-keys.use-case';
import { NotifyUseCase } from '../../notification/application/use-cases/notify/notify.use-case';
import { type BudgetNotice, BudgetNotifier } from '../domain/budget-notifier';

@Injectable()
export class NotificationBudgetNotifier extends BudgetNotifier {
  constructor(
    private readonly notifyUseCase: NotifyUseCase,
    private readonly findDedupeKeys: FindDedupeKeysUseCase,
  ) {
    super();
  }

  sentKeys(userId: string, dedupeKeyPrefix: string): Promise<string[]> {
    return this.findDedupeKeys.execute({ userId, prefix: dedupeKeyPrefix });
  }

  async notify(notice: BudgetNotice): Promise<void> {
    await this.notifyUseCase.execute({ type: notice.type, userId: notice.userId, data: notice.data, dedupeKey: notice.dedupeKey });
  }
}
