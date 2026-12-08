import { CurrentUser } from '@nestjs/authentication';
import { Controller, Get, Header, Query, StreamableFile, UseGuards } from '@nestjs/common';

import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { ExportAccountUseCase } from '../../application/use-cases/export-account/export-account.use-case';
import { AccountExportRateLimitGuard } from './account-export-rate-limit.guard';
import { type ExportQuery, exportQuerySchema } from './schemas/export-query.schema';

const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Controller('api/account/export')
export class AccountExportController {
  constructor(private readonly exportAccount: ExportAccountUseCase) {}

  @Get()
  @UseGuards(AccountExportRateLimitGuard)
  @Header('Cache-Control', 'no-store')
  async export(
    @CurrentUser() user: User,
    @Query(new UnprocessableEntitySchemaPipe(exportQuerySchema, 'Invalid query')) query: ExportQuery,
  ): Promise<StreamableFile> {
    const { file, fileName } = await this.exportAccount.execute({
      userId: user.id,
      locale: query.locale,
      currency: query.currency,
    });
    return new StreamableFile(file, {
      type: XLSX_CONTENT_TYPE,
      disposition: `attachment; filename="${fileName}"`,
    });
  }
}
