export abstract class CategoryOwnershipChecker {
  abstract belongsToUser(categoryId: string, userId: string): Promise<boolean>;
}
