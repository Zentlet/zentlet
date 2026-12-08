import { type MemberJoinedNotice, TransactionListNotifier } from '../../domain/transaction-list/transaction-list-notifier';

export type RecordedMemberJoined = { ownerId: string; notice: MemberJoinedNotice };

export class RecordingTransactionListNotifier extends TransactionListNotifier {
  readonly memberJoinedNotices: RecordedMemberJoined[] = [];

  async memberJoined(ownerId: string, notice: MemberJoinedNotice): Promise<void> {
    this.memberJoinedNotices.push({ ownerId, notice });
  }
}
