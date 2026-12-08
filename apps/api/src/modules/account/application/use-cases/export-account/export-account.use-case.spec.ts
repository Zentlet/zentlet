import { afterEach, describe, expect, it, vi } from 'vitest';

import { type LogContext, Logger } from '../../../../../shared/infrastructure/logger/logger';
import type { ExportedCategory, ExportedTransaction } from '../../../domain/account-export';
import { SpreadsheetWriter } from '../../../domain/spreadsheet-writer.port';
import type { Workbook } from '../../../domain/workbook';
import { InMemoryAccountExportRepository } from '../../../infrastructure/in-memory-account-export.repository';
import { ExportAccountUseCase } from './export-account.use-case';

const USER_ID = 'user-1';
const WRITTEN_FILE = new Uint8Array([1, 2, 3]);

class RecordingSpreadsheetWriter extends SpreadsheetWriter {
  written: Workbook | null = null;

  write(workbook: Workbook): Promise<Uint8Array> {
    this.written = workbook;
    return Promise.resolve(WRITTEN_FILE);
  }
}

class RecordingLogger extends Logger {
  readonly infos: { context: LogContext; message: string }[] = [];

  debug(): void {}

  info(context: LogContext, message: string): void {
    this.infos.push({ context, message });
  }

  warn(): void {}

  error(): void {}
}

function transaction(overrides: Partial<ExportedTransaction> = {}): ExportedTransaction {
  return {
    transactionDate: new Date('2026-11-20T00:00:00.000Z'),
    type: 'expense',
    amount: 42.5,
    description: 'Lunch',
    reference: 'REF-1',
    categoryName: 'Food',
    ...overrides,
  };
}

function category(overrides: Partial<ExportedCategory> = {}): ExportedCategory {
  return {
    name: 'Food',
    icon: 'utensils',
    color: '#ff0000',
    description: null,
    createdAt: new Date('2026-01-10T12:00:00.000Z'),
    transactionCount: 3,
    privateListBudget: null,
    ...overrides,
  };
}

function buildUseCase() {
  const accountExportRepository = new InMemoryAccountExportRepository();
  const spreadsheetWriter = new RecordingSpreadsheetWriter();
  const logger = new RecordingLogger();
  return {
    accountExportRepository,
    spreadsheetWriter,
    logger,
    useCase: new ExportAccountUseCase(accountExportRepository, spreadsheetWriter, logger),
  };
}

function writtenWorkbook(spreadsheetWriter: RecordingSpreadsheetWriter): Workbook {
  if (!spreadsheetWriter.written) {
    throw new Error('No workbook was written');
  }
  return spreadsheetWriter.written;
}

describe('ExportAccountUseCase', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes the transactions sheet with Spanish labels and day-first dates', async () => {
    const { accountExportRepository, spreadsheetWriter, useCase } = buildUseCase();
    accountExportRepository.seedTransaction(USER_ID, transaction({ description: null, reference: null }));

    await useCase.execute({ userId: USER_ID, locale: 'es', currency: undefined });

    const [transactionsSheet] = writtenWorkbook(spreadsheetWriter);
    expect(transactionsSheet.name).toBe('Movimientos');
    expect(transactionsSheet.columnWidths).toEqual([12, 10, 20, 40, 14, 20]);
    expect(transactionsSheet.frozenRowCount).toBe(1);
    expect(transactionsSheet.rows).toEqual([
      ['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Monto', 'Referencia'].map((value) => ({ kind: 'text', value, bold: true })),
      [
        { kind: 'date', value: new Date('2026-11-20T00:00:00.000Z'), format: 'dd/mm/yyyy' },
        { kind: 'text', value: 'Gasto', bold: false },
        { kind: 'text', value: 'Food', bold: false },
        { kind: 'text', value: '', bold: false },
        { kind: 'number', value: 42.5, format: '#,##0.00' },
        { kind: 'text', value: '', bold: false },
      ],
    ]);
  });

  it('writes English labels, month-first dates and the currency in the amount header', async () => {
    const { accountExportRepository, spreadsheetWriter, useCase } = buildUseCase();
    accountExportRepository.seedTransaction(USER_ID, transaction({ type: 'income' }));

    await useCase.execute({ userId: USER_ID, locale: 'en', currency: 'USD' });

    const [transactionsSheet, categoriesSheet] = writtenWorkbook(spreadsheetWriter);
    expect(transactionsSheet.name).toBe('Transactions');
    expect(categoriesSheet.name).toBe('Categories');
    expect(transactionsSheet.rows[0]?.[4]).toEqual({ kind: 'text', value: 'Amount (USD)', bold: true });
    expect(transactionsSheet.rows[1]?.[0]).toEqual({
      kind: 'date',
      value: new Date('2026-11-20T00:00:00.000Z'),
      format: 'mm/dd/yyyy',
    });
    expect(transactionsSheet.rows[1]?.[1]).toEqual({ kind: 'text', value: 'Income', bold: false });
  });

  it('leaves the amount header alone when no currency is given', async () => {
    const { spreadsheetWriter, useCase } = buildUseCase();

    await useCase.execute({ userId: USER_ID, locale: 'en', currency: '' });

    const [transactionsSheet] = writtenWorkbook(spreadsheetWriter);
    expect(transactionsSheet.rows[0]?.[4]).toEqual({ kind: 'text', value: 'Amount', bold: true });
  });

  it('writes each category with its transaction count and its private-list budget', async () => {
    const { accountExportRepository, spreadsheetWriter, useCase } = buildUseCase();
    accountExportRepository.seedCategory(
      USER_ID,
      category({
        name: 'Food',
        description: 'Groceries',
        privateListBudget: { kind: 'recurring', periodUnit: 'month', periodCount: 1, latestLimitAmount: 600 },
      }),
    );
    accountExportRepository.seedCategory(USER_ID, category({ name: 'Rent', transactionCount: 0 }));
    accountExportRepository.seedCategory(
      USER_ID,
      category({
        name: 'Trips',
        privateListBudget: { kind: 'once', periodUnit: 'month', periodCount: 2, latestLimitAmount: null },
      }),
    );

    await useCase.execute({ userId: USER_ID, locale: 'es', currency: undefined });

    const [, categoriesSheet] = writtenWorkbook(spreadsheetWriter);
    expect(categoriesSheet.name).toBe('Categorías');
    expect(categoriesSheet.columnWidths).toEqual([24, 8, 10, 40, 14, 12, 14, 24]);
    expect(categoriesSheet.rows[0]).toEqual(
      ['Nombre', 'Icono', 'Color', 'Descripción', 'Movimientos', 'Creada', 'Presupuesto', 'Periodo del presupuesto'].map(
        (value) => ({ kind: 'text', value, bold: true }),
      ),
    );
    expect(categoriesSheet.rows.slice(1)).toEqual([
      [
        { kind: 'text', value: 'Food', bold: false },
        { kind: 'text', value: 'utensils', bold: false },
        { kind: 'text', value: '#ff0000', bold: false },
        { kind: 'text', value: 'Groceries', bold: false },
        { kind: 'number', value: 3, format: null },
        { kind: 'date', value: new Date('2026-01-10T12:00:00.000Z'), format: 'dd/mm/yyyy' },
        { kind: 'number', value: 600, format: '#,##0.00' },
        { kind: 'text', value: 'Mensual · se repite', bold: false },
      ],
      [
        { kind: 'text', value: 'Rent', bold: false },
        { kind: 'text', value: 'utensils', bold: false },
        { kind: 'text', value: '#ff0000', bold: false },
        { kind: 'text', value: '', bold: false },
        { kind: 'number', value: 0, format: null },
        { kind: 'date', value: new Date('2026-01-10T12:00:00.000Z'), format: 'dd/mm/yyyy' },
        null,
        null,
      ],
      [
        { kind: 'text', value: 'Trips', bold: false },
        { kind: 'text', value: 'utensils', bold: false },
        { kind: 'text', value: '#ff0000', bold: false },
        { kind: 'text', value: '', bold: false },
        { kind: 'number', value: 3, format: null },
        { kind: 'date', value: new Date('2026-01-10T12:00:00.000Z'), format: 'dd/mm/yyyy' },
        null,
        { kind: 'text', value: 'month · una vez', bold: false },
      ],
    ]);
  });

  it('returns the written file named after the current day', async () => {
    const { useCase } = buildUseCase();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T23:30:00.000Z'));

    const output = await useCase.execute({ userId: USER_ID, locale: 'es', currency: undefined });

    expect(output).toEqual({ file: WRITTEN_FILE, fileName: 'zentlet-2026-12-07.xlsx' });
  });

  it('exports only the rows of the requesting user', async () => {
    const { accountExportRepository, spreadsheetWriter, useCase } = buildUseCase();
    accountExportRepository.seedTransaction(USER_ID, transaction({ description: 'Mine' }));
    accountExportRepository.seedTransaction('user-2', transaction({ description: 'Theirs' }));
    accountExportRepository.seedCategory('user-2', category({ name: 'Their category' }));

    await useCase.execute({ userId: USER_ID, locale: 'es', currency: undefined });

    const [transactionsSheet, categoriesSheet] = writtenWorkbook(spreadsheetWriter);
    expect(transactionsSheet.rows).toHaveLength(2);
    expect(transactionsSheet.rows[1]?.[3]).toEqual({ kind: 'text', value: 'Mine', bold: false });
    expect(categoriesSheet.rows).toHaveLength(1);
  });

  it('logs how many rows were exported', async () => {
    const { accountExportRepository, logger, useCase } = buildUseCase();
    accountExportRepository.seedTransaction(USER_ID, transaction());
    accountExportRepository.seedTransaction(USER_ID, transaction());
    accountExportRepository.seedCategory(USER_ID, category());

    await useCase.execute({ userId: USER_ID, locale: 'es', currency: undefined });

    expect(logger.infos).toEqual([
      { context: { userId: USER_ID, transactions: 2, categories: 1 }, message: 'account.exported' },
    ]);
  });
});
