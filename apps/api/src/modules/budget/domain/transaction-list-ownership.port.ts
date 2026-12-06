export abstract class TransactionListOwnershipPort {
  abstract belongsToUser(listId: string, userId: string): Promise<boolean>;
}
