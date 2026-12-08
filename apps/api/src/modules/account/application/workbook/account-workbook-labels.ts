export const EXPORT_LOCALES = ['es', 'en'] as const;

export type ExportLocale = (typeof EXPORT_LOCALES)[number];

export const DEFAULT_EXPORT_LOCALE: ExportLocale = 'es';

export type BudgetPeriodName = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly';

export type AccountWorkbookLabels = {
  sheets: { transactions: string; categories: string };
  columns: {
    date: string;
    type: string;
    category: string;
    description: string;
    amount: string;
    reference: string;
    name: string;
    icon: string;
    color: string;
    transactions: string;
    createdAt: string;
    budget: string;
    budgetPeriod: string;
  };
  transactionTypes: Record<string, string>;
  budgetPeriods: Record<BudgetPeriodName, string>;
  budgetKinds: Record<string, string>;
};

export const ACCOUNT_WORKBOOK_LABELS: Record<ExportLocale, AccountWorkbookLabels> = {
  es: {
    sheets: { transactions: 'Movimientos', categories: 'Categorías' },
    columns: {
      date: 'Fecha',
      type: 'Tipo',
      category: 'Categoría',
      description: 'Descripción',
      amount: 'Monto',
      reference: 'Referencia',
      name: 'Nombre',
      icon: 'Icono',
      color: 'Color',
      transactions: 'Movimientos',
      createdAt: 'Creada',
      budget: 'Presupuesto',
      budgetPeriod: 'Periodo del presupuesto',
    },
    transactionTypes: { expense: 'Gasto', income: 'Ingreso' },
    budgetPeriods: {
      weekly: 'Semanal',
      biweekly: 'Quincenal',
      monthly: 'Mensual',
      quarterly: 'Trimestral',
      yearly: 'Anual',
    },
    budgetKinds: { recurring: 'se repite', once: 'una vez' },
  },
  en: {
    sheets: { transactions: 'Transactions', categories: 'Categories' },
    columns: {
      date: 'Date',
      type: 'Type',
      category: 'Category',
      description: 'Description',
      amount: 'Amount',
      reference: 'Reference',
      name: 'Name',
      icon: 'Icon',
      color: 'Color',
      transactions: 'Transactions',
      createdAt: 'Created',
      budget: 'Budget',
      budgetPeriod: 'Budget period',
    },
    transactionTypes: { expense: 'Expense', income: 'Income' },
    budgetPeriods: {
      weekly: 'Weekly',
      biweekly: 'Twice a month',
      monthly: 'Monthly',
      quarterly: 'Quarterly',
      yearly: 'Yearly',
    },
    budgetKinds: { recurring: 'repeats', once: 'just once' },
  },
};

export const EXPORT_DATE_FORMATS: Record<ExportLocale, string> = {
  es: 'dd/mm/yyyy',
  en: 'mm/dd/yyyy',
};
