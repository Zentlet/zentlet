export type ExportedTransaction = {
  transactionDate: Date;
  type: string;
  amount: number;
  description: string | null;
  reference: string | null;
  categoryName: string;
};

export type ExportedCategoryBudget = {
  kind: string;
  periodUnit: string;
  periodCount: number;
  latestLimitAmount: number | null;
};

export type ExportedCategory = {
  name: string;
  icon: string;
  color: string;
  description: string | null;
  createdAt: Date;
  transactionCount: number;
  privateListBudget: ExportedCategoryBudget | null;
};

export type AccountExportData = {
  transactions: ExportedTransaction[];
  categories: ExportedCategory[];
};
