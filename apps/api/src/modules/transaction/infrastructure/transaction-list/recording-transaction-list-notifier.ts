import {
  type MemberJoinedNotice,
  type OwnershipReceivedNotice,
  TransactionListNotifier,
} from '../../domain/transaction-list/transaction-list-notifier';

export type RecordedMemberJoined = { ownerId: string; notice: MemberJoinedNotice };
export type RecordedOwnershipReceived = { newOwnerId: string; notice: OwnershipReceivedNotice };

export class RecordingTransactionListNotifier extends TransactionListNotifier {
  readonly memberJoinedNotices: RecordedMemberJoined[] = [];
  readonly ownershipReceivedNotices: RecordedOwnershipReceived[] = [];

  async memberJoined(ownerId: string, notice: MemberJoinedNotice): Promise<void> {
    this.memberJoinedNotices.push({ ownerId, notice });
  }

  async ownershipReceived(newOwnerId: string, notice: OwnershipReceivedNotice): Promise<void> {
    this.ownershipReceivedNotices.push({ newOwnerId, notice });
  }
}
