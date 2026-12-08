export type MemberJoinedNotice = {
  listId: string;
  listName: string;
  memberName: string;
};

export abstract class TransactionListNotifier {
  abstract memberJoined(ownerId: string, notice: MemberJoinedNotice): Promise<void>;
}
