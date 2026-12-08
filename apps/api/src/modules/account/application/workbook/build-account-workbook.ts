import type { AccountExportData, ExportedCategory, ExportedCategoryBudget, ExportedTransaction } from '../../domain/account-export';
import type { Workbook, WorkbookCell, WorkbookNumberCell } from '../../domain/workbook';
import type { AccountWorkbookLabels, BudgetPeriodName } from './account-workbook-labels';

const AMOUNT_FORMAT = '#,##0.00';
const FROZEN_HEADER_ROWS = 1;
const TRANSACTION_COLUMN_WIDTHS = [12, 10, 20, 40, 14, 20];
const CATEGORY_COLUMN_WIDTHS = [24, 8, 10, 40, 14, 12, 14, 24];

const BUDGET_PERIOD_RULES: { name: BudgetPeriodName; periodUnit: string; periodCount: number }[] = [
  { name: 'weekly', periodUnit: 'week', periodCount: 1 },
  { name: 'biweekly', periodUnit: 'half_month', periodCount: 1 },
  { name: 'monthly', periodUnit: 'month', periodCount: 1 },
  { name: 'quarterly', periodUnit: 'month', periodCount: 3 },
  { name: 'yearly', periodUnit: 'year', periodCount: 1 },
];

type Column<Row> = { header: string; cell: (row: Row) => WorkbookCell | null };

const text = (value: string): WorkbookCell => ({ kind: 'text', value, bold: false });

const amount = (value: number): WorkbookNumberCell => ({ kind: 'number', value, format: AMOUNT_FORMAT });

function rowsOf<Row>(items: Row[], columns: Column<Row>[]): (WorkbookCell | null)[][] {
  const headerRow: WorkbookCell[] = columns.map(({ header }) => ({ kind: 'text', value: header, bold: true }));
  const itemRows = items.map((item) => columns.map(({ cell }) => cell(item)));
  return [headerRow, ...itemRows];
}

function budgetPeriodNameOf(budget: ExportedCategoryBudget): BudgetPeriodName | null {
  const rule = BUDGET_PERIOD_RULES.find(
    ({ periodUnit, periodCount }) => periodUnit === budget.periodUnit && periodCount === budget.periodCount,
  );
  return rule?.name ?? null;
}

function budgetPeriodCell(budget: ExportedCategoryBudget | null, labels: AccountWorkbookLabels): WorkbookCell | null {
  if (!budget) {
    return null;
  }
  const periodName = budgetPeriodNameOf(budget);
  const periodLabel = periodName ? labels.budgetPeriods[periodName] : budget.periodUnit;
  const kindLabel = labels.budgetKinds[budget.kind] ?? budget.kind;
  return text(`${periodLabel} · ${kindLabel}`);
}

function budgetAmountCell(budget: ExportedCategoryBudget | null): WorkbookCell | null {
  if (!budget || budget.latestLimitAmount === null) {
    return null;
  }
  return amount(budget.latestLimitAmount);
}

export function buildAccountWorkbook(data: AccountExportData, labels: AccountWorkbookLabels, dateFormat: string): Workbook {
  const { columns } = labels;

  const transactionColumns: Column<ExportedTransaction>[] = [
    { header: columns.date, cell: (transaction) => ({ kind: 'date', value: transaction.transactionDate, format: dateFormat }) },
    { header: columns.type, cell: (transaction) => text(labels.transactionTypes[transaction.type] ?? transaction.type) },
    { header: columns.category, cell: (transaction) => text(transaction.categoryName) },
    { header: columns.description, cell: (transaction) => text(transaction.description ?? '') },
    { header: columns.amount, cell: (transaction) => amount(transaction.amount) },
    { header: columns.reference, cell: (transaction) => text(transaction.reference ?? '') },
  ];

  const categoryColumns: Column<ExportedCategory>[] = [
    { header: columns.name, cell: (category) => text(category.name) },
    { header: columns.icon, cell: (category) => text(category.icon) },
    { header: columns.color, cell: (category) => text(category.color) },
    { header: columns.description, cell: (category) => text(category.description ?? '') },
    { header: columns.transactions, cell: (category) => ({ kind: 'number', value: category.transactionCount, format: null }) },
    { header: columns.createdAt, cell: (category) => ({ kind: 'date', value: category.createdAt, format: dateFormat }) },
    { header: columns.budget, cell: (category) => budgetAmountCell(category.privateListBudget) },
    { header: columns.budgetPeriod, cell: (category) => budgetPeriodCell(category.privateListBudget, labels) },
  ];

  return [
    {
      name: labels.sheets.transactions,
      columnWidths: TRANSACTION_COLUMN_WIDTHS,
      frozenRowCount: FROZEN_HEADER_ROWS,
      rows: rowsOf(data.transactions, transactionColumns),
    },
    {
      name: labels.sheets.categories,
      columnWidths: CATEGORY_COLUMN_WIDTHS,
      frozenRowCount: FROZEN_HEADER_ROWS,
      rows: rowsOf(data.categories, categoryColumns),
    },
  ];
}
