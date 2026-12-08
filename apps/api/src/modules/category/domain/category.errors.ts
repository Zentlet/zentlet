export class CategoryNotFoundError extends Error {
  constructor(id: string) {
    super(`Category "${id}" was not found or is not owned by this user`);
    this.name = 'CategoryNotFoundError';
  }
}

export class CategoryIdTakenError extends Error {
  constructor(id: string) {
    super(`Category id "${id}" already belongs to another user`);
    this.name = 'CategoryIdTakenError';
  }
}

export class CategoryLimitReachedError extends Error {
  constructor(maxCategoriesPerUser: number) {
    super(`A user can own at most ${maxCategoriesPerUser} categories`);
    this.name = 'CategoryLimitReachedError';
  }
}

export class CategoryHasTransactionsError extends Error {
  constructor(id: string) {
    super(`Category "${id}" is still referenced by transactions`);
    this.name = 'CategoryHasTransactionsError';
  }
}
