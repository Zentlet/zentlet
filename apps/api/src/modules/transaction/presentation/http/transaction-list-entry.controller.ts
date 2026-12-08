import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';

import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { AssignTransactionListEntriesUseCase } from '../../application/use-cases/assign-transaction-list-entries/assign-transaction-list-entries.use-case';
import { ListTransactionListEntriesUseCase } from '../../application/use-cases/list-transaction-list-entries/list-transaction-list-entries.use-case';
import { RemoveTransactionListEntryUseCase } from '../../application/use-cases/remove-transaction-list-entry/remove-transaction-list-entry.use-case';
import {
  type AssignTransactionListEntriesBody,
  assignTransactionListEntriesSchema,
  type TransactionListEntriesQuery,
  transactionListEntriesQuerySchema,
} from './schemas/transaction-list.schema';
import { rethrowAsTransactionListHttpError } from './transaction-http-errors';
import { type TransactionListEntryPageResponse, toTransactionListEntryResponse } from './transaction-list.response';

@Controller('api/list/:id/entries')
export class TransactionListEntryController {
  constructor(
    private readonly listTransactionListEntries: ListTransactionListEntriesUseCase,
    private readonly assignTransactionListEntries: AssignTransactionListEntriesUseCase,
    private readonly removeTransactionListEntry: RemoveTransactionListEntryUseCase,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: User,
    @Param('id') listId: string,
    @Query(new UnprocessableEntitySchemaPipe(transactionListEntriesQuerySchema, 'Invalid query')) query: TransactionListEntriesQuery,
  ): Promise<TransactionListEntryPageResponse> {
    const page = await this.listTransactionListEntries
      .execute({ userId: user.id, listId, cursor: query.cursor, limit: query.limit })
      .catch(rethrowAsTransactionListHttpError);
    return { items: page.entries.map(toTransactionListEntryResponse), nextCursor: page.nextCursor };
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  async assign(
    @CurrentUser() user: User,
    @Param('id') listId: string,
    @Body(new UnprocessableEntitySchemaPipe(assignTransactionListEntriesSchema, 'Invalid body')) body: AssignTransactionListEntriesBody,
  ): Promise<{ assigned: number }> {
    const assigned = await this.assignTransactionListEntries
      .execute({ userId: user.id, listId, transactionIds: body.transactionIds })
      .catch(rethrowAsTransactionListHttpError);
    return { assigned };
  }

  @Delete(':transactionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: User,
    @Param('id') listId: string,
    @Param('transactionId') transactionId: string,
  ): Promise<void> {
    await this.removeTransactionListEntry
      .execute({ userId: user.id, listId, transactionId })
      .catch(rethrowAsTransactionListHttpError);
  }
}
