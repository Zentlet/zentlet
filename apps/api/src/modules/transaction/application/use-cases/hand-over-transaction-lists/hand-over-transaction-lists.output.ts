export type HandOverTransactionListsOutput = {
  handedOver: { listId: string; listName: string; newOwnerId: string }[];
  deletedListIds: string[];
};
