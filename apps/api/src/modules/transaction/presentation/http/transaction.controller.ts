import { Body, Controller, Delete, Get, HttpCode, HttpException, HttpStatus, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { Response } from 'express';

import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { CreateTransactionUseCase } from '../../application/use-cases/create-transaction/create-transaction.use-case';
import { DeleteTransactionUseCase } from '../../application/use-cases/delete-transaction/delete-transaction.use-case';
import { GetTransactionUseCase } from '../../application/use-cases/get-transaction/get-transaction.use-case';
import { ListTransactionsUseCase } from '../../application/use-cases/list-transactions/list-transactions.use-case';
import { SummarizeTransactionsByCategoryUseCase } from '../../application/use-cases/summarize-transactions-by-category/summarize-transactions-by-category.use-case';
import type { SummarizeTransactionsByCategoryOutput } from '../../application/use-cases/summarize-transactions-by-category/summarize-transactions-by-category.output';
import { UpdateTransactionUseCase } from '../../application/use-cases/update-transaction/update-transaction.use-case';
import type { TransactionPatch } from '../../domain/transaction/transaction';
import { fromIsoDate } from './iso-date';
import {
  type CreateTransactionBody,
  createTransactionSchema,
  type TransactionListQuery,
  transactionListQuerySchema,
  type TransactionSummaryQuery,
  transactionSummaryQuerySchema,
  type UpdateTransactionBody,
  updateTransactionSchema,
} from './schemas/transaction.schema';
import { rethrowAsTransactionHttpError } from './transaction-http-errors';
import { type TransactionPageResponse, type TransactionResponse, toTransactionResponse } from './transaction.response';

const RECURRING_TRANSACTIONS_UNAVAILABLE = 'Recurring transactions are not available yet';

function optionalIsoDate(isoDate: string | undefined): Date | undefined {
  return isoDate ? fromIsoDate(isoDate) : undefined;
}

function toTransactionPatch(body: UpdateTransactionBody): TransactionPatch {
  const patch: TransactionPatch = {};
  if (body.type !== undefined) {
    patch.type = body.type;
  }
  if (body.amount !== undefined) {
    patch.amount = body.amount;
  }
  if (body.categoryId !== undefined) {
    patch.categoryId = body.categoryId;
  }
  if (body.description !== undefined) {
    patch.description = body.description;
  }
  if (body.reference !== undefined) {
    patch.reference = body.reference;
  }
  if (body.transactionDate !== undefined) {
    patch.transactionDate = fromIsoDate(body.transactionDate);
  }
  return patch;
}

@Controller('api/transaction')
export class TransactionController {
  constructor(
    private readonly listTransactions: ListTransactionsUseCase,
    private readonly summarizeTransactionsByCategory: SummarizeTransactionsByCategoryUseCase,
    private readonly getTransaction: GetTransactionUseCase,
    private readonly createTransaction: CreateTransactionUseCase,
    private readonly updateTransaction: UpdateTransactionUseCase,
    private readonly deleteTransaction: DeleteTransactionUseCase,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: User,
    @Query(new UnprocessableEntitySchemaPipe(transactionListQuerySchema, 'Invalid query')) query: TransactionListQuery,
  ): Promise<TransactionPageResponse> {
    const page = await this.listTransactions
      .execute({
        userId: user.id,
        type: query.type,
        categoryId: query.categoryId,
        listId: query.listId,
        from: optionalIsoDate(query.from),
        before: optionalIsoDate(query.to),
        search: query.q,
        cursor: query.cursor,
        limit: query.limit,
      })
      .catch(rethrowAsTransactionHttpError);
    return { items: page.transactions.map(toTransactionResponse), nextCursor: page.nextCursor };
  }

  @Get('summary')
  summary(
    @CurrentUser() user: User,
    @Query(new UnprocessableEntitySchemaPipe(transactionSummaryQuerySchema, 'Invalid query')) query: TransactionSummaryQuery,
  ): Promise<SummarizeTransactionsByCategoryOutput> {
    return this.summarizeTransactionsByCategory.execute({
      userId: user.id,
      listId: query.listId,
      from: optionalIsoDate(query.from),
      before: optionalIsoDate(query.to),
      transactionIdsToCheck: query.ids,
    });
  }

  @Get(':id')
  async findOne(@CurrentUser() user: User, @Param('id') id: string): Promise<TransactionResponse> {
    const transaction = await this.getTransaction.execute({ id, userId: user.id }).catch(rethrowAsTransactionHttpError);
    return toTransactionResponse(transaction);
  }

  @Post()
  async create(
    @CurrentUser() user: User,
    @Body(new UnprocessableEntitySchemaPipe(createTransactionSchema, 'Invalid body')) body: CreateTransactionBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TransactionResponse> {
    if (body.recurrence) {
      throw new HttpException({ message: RECURRING_TRANSACTIONS_UNAVAILABLE }, HttpStatus.NOT_IMPLEMENTED);
    }

    const result = await this.createTransaction
      .execute({
        id: body.id,
        userId: user.id,
        type: body.type,
        amount: body.amount,
        categoryId: body.categoryId,
        description: body.description,
        reference: body.reference ?? null,
        transactionDate: fromIsoDate(body.transactionDate),
        listId: body.listId ?? undefined,
      })
      .catch(rethrowAsTransactionHttpError);
    response.status(result.created ? HttpStatus.CREATED : HttpStatus.OK);
    return toTransactionResponse(result.transaction);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body(new UnprocessableEntitySchemaPipe(updateTransactionSchema, 'Invalid body')) body: UpdateTransactionBody,
  ): Promise<TransactionResponse> {
    const { transaction } = await this.updateTransaction
      .execute({ id, userId: user.id, patch: toTransactionPatch(body) })
      .catch(rethrowAsTransactionHttpError);
    return toTransactionResponse(transaction);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    await this.deleteTransaction.execute({ id, userId: user.id }).catch(rethrowAsTransactionHttpError);
  }
}
