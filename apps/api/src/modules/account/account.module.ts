import { Module } from '@nestjs/common';

import { ExportAccountUseCase } from './application/use-cases/export-account/export-account.use-case';
import { AccountExportRepository } from './domain/account-export.repository';
import { SpreadsheetWriter } from './domain/spreadsheet-writer.port';
import { PrismaAccountExportRepository } from './infrastructure/prisma-account-export.repository';
import { XlsxSpreadsheetWriter } from './infrastructure/xlsx/xlsx-spreadsheet-writer';
import { AccountExportController } from './presentation/http/account-export.controller';
import { AccountExportRateLimitGuard } from './presentation/http/account-export-rate-limit.guard';

@Module({
  controllers: [AccountExportController],
  providers: [
    ExportAccountUseCase,
    AccountExportRateLimitGuard,
    { provide: AccountExportRepository, useClass: PrismaAccountExportRepository },
    { provide: SpreadsheetWriter, useClass: XlsxSpreadsheetWriter },
  ],
})
export class AccountModule {}
