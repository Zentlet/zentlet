export type MemberJoinedNotice = {
  listId: string;
  listName: string;
  memberName: string;
};

export type OwnershipReceivedNotice = {
  listId: string;
  listName: string;
};

export abstract class TransactionListNotifier {
  abstract memberJoined(ownerId: string, notice: MemberJoinedNotice): Promise<void>;
  abstract ownershipReceived(newOwnerId: string, notice: OwnershipReceivedNotice): Promise<void>;
}
