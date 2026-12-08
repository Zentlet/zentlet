export abstract class ListPlacementPort {
  abstract acceptsBudgetIn(listId: string, userId: string): Promise<boolean>;
}
