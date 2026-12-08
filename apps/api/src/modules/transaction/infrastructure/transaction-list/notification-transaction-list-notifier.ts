import { Injectable } from '@nestjs/common';

import { NotifyUseCase } from '../../../notification/application/use-cases/notify/notify.use-case';
import { type MemberJoinedNotice, TransactionListNotifier } from '../../domain/transaction-list/transaction-list-notifier';

@Injectable()
export class NotificationTransactionListNotifier extends TransactionListNotifier {
  constructor(private readonly notifyUseCase: NotifyUseCase) {
    super();
  }

  async memberJoined(ownerId: string, notice: MemberJoinedNotice): Promise<void> {
    await this.notifyUseCase.execute({
      type: 'list.joined',
      userId: ownerId,
      data: notice,
      dedupeKey: `list.joined:${notice.listId}:${Date.now()}`,
    });
  }
}
