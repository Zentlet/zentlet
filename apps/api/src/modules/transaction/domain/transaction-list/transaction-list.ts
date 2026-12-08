export type TransactionListRole = 'owner' | 'editor' | 'viewer';

export type TransactionList = {
  id: string;
  ownerId: string;
  privateOwnerId: string | null;
  currency: string;
  name: string;
  icon: string;
  color: string;
  description: string | null;
};

export type NewTransactionList = {
  id: string;
  ownerId: string;
  name: string;
  icon: string;
  color: string;
  description: string | null;
  currency: string;
};

export type TransactionListChanges = Partial<Pick<TransactionList, 'name' | 'icon' | 'color' | 'description'>>;

export type ListMembership = {
  role: TransactionListRole;
  list: {
    currency: string;
    privateOwnerId: string | null;
    archivedAt: Date | null;
  };
};
