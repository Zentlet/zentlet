export abstract class CategoryOwnershipPort {
  abstract belongsToUser(categoryId: string, userId: string): Promise<boolean>;
}
