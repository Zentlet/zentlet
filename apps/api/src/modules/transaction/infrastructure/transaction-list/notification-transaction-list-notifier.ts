import { Injectable } from '@nestjs/common';

import { NotifyUseCase } from '../../../notification/application/use-cases/notify/notify.use-case';
import {
  type MemberJoinedNotice,
  type OwnershipReceivedNotice,
  TransactionListNotifier,
} from '../../domain/transaction-list/transaction-list-notifier';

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

  async ownershipReceived(newOwnerId: string, notice: OwnershipReceivedNotice): Promise<void> {
    await this.notifyUseCase.execute({
      type: 'list.owned',
      userId: newOwnerId,
      data: notice,
      dedupeKey: `list.owned:${notice.listId}`,
    });
  }
}
