export type WorkbookTextCell = { kind: 'text'; value: string; bold: boolean };

export type WorkbookNumberCell = { kind: 'number'; value: number; format: string | null };

export type WorkbookDateCell = { kind: 'date'; value: Date; format: string };

export type WorkbookCell = WorkbookTextCell | WorkbookNumberCell | WorkbookDateCell;

export type WorkbookSheet = {
  name: string;
  columnWidths: number[];
  frozenRowCount: number;
  rows: (WorkbookCell | null)[][];
};

export type Workbook = WorkbookSheet[];
