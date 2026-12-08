import { Injectable } from '@nestjs/common';

import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { AccountExportRepository } from '../../../domain/account-export.repository';
import { SpreadsheetWriter } from '../../../domain/spreadsheet-writer.port';
import {
  ACCOUNT_WORKBOOK_LABELS,
  type AccountWorkbookLabels,
  EXPORT_DATE_FORMATS,
} from '../../workbook/account-workbook-labels';
import { buildAccountWorkbook } from '../../workbook/build-account-workbook';
import type { ExportAccountInput } from './export-account.input';
import type { ExportAccountOutput } from './export-account.output';

function withCurrencyInAmountHeader(labels: AccountWorkbookLabels, currency: string | undefined): AccountWorkbookLabels {
  if (!currency) {
    return labels;
  }
  return { ...labels, columns: { ...labels.columns, amount: `${labels.columns.amount} (${currency})` } };
}

function exportFileName(now: Date): string {
  const isoDay = now.toISOString().slice(0, 10);
  return `zentlet-${isoDay}.xlsx`;
}

@Injectable()
export class ExportAccountUseCase {
  constructor(
    private readonly accountExportRepository: AccountExportRepository,
    private readonly spreadsheetWriter: SpreadsheetWriter,
    private readonly logger: Logger,
  ) {}

  async execute(input: ExportAccountInput): Promise<ExportAccountOutput> {
    const data = await this.accountExportRepository.findByUserId(input.userId);

    const labels = withCurrencyInAmountHeader(ACCOUNT_WORKBOOK_LABELS[input.locale], input.currency);
    const workbook = buildAccountWorkbook(data, labels, EXPORT_DATE_FORMATS[input.locale]);
    const file = await this.spreadsheetWriter.write(workbook);

    this.logger.info(
      { userId: input.userId, transactions: data.transactions.length, categories: data.categories.length },
      'account.exported',
    );

    return { file, fileName: exportFileName(new Date()) };
  }
}
