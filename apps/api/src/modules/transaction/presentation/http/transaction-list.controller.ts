import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Res } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { Response } from 'express';

import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { CreateTransactionListUseCase } from '../../application/use-cases/create-transaction-list/create-transaction-list.use-case';
import { DeleteTransactionListUseCase } from '../../application/use-cases/delete-transaction-list/delete-transaction-list.use-case';
import { GetTransactionListUseCase } from '../../application/use-cases/get-transaction-list/get-transaction-list.use-case';
import { ListTransactionListsUseCase } from '../../application/use-cases/list-transaction-lists/list-transaction-lists.use-case';
import { UpdateTransactionListUseCase } from '../../application/use-cases/update-transaction-list/update-transaction-list.use-case';
import type { TransactionListChanges } from '../../domain/transaction-list/transaction-list';
import {
  type CreateTransactionListBody,
  createTransactionListSchema,
  type UpdateTransactionListBody,
  updateTransactionListSchema,
} from './schemas/transaction-list.schema';
import { rethrowAsTransactionListHttpError } from './transaction-http-errors';
import {
  type TransactionListDetailResponse,
  type TransactionListResponse,
  toTransactionListDetailResponse,
  toTransactionListResponse,
} from './transaction-list.response';

function toTransactionListChanges(body: UpdateTransactionListBody): TransactionListChanges {
  const changes: TransactionListChanges = {};
  if (body.name !== undefined) {
    changes.name = body.name;
  }
  if (body.icon !== undefined) {
    changes.icon = body.icon;
  }
  if (body.color !== undefined) {
    changes.color = body.color;
  }
  if (body.description !== undefined) {
    changes.description = body.description;
  }
  return changes;
}

@Controller('api/list')
export class TransactionListController {
  constructor(
    private readonly listTransactionLists: ListTransactionListsUseCase,
    private readonly createTransactionList: CreateTransactionListUseCase,
    private readonly getTransactionList: GetTransactionListUseCase,
    private readonly updateTransactionList: UpdateTransactionListUseCase,
    private readonly deleteTransactionList: DeleteTransactionListUseCase,
  ) {}

  @Get()
  async list(@CurrentUser() user: User): Promise<TransactionListResponse[]> {
    const lists = await this.listTransactionLists.execute(user.id);
    return lists.map(toTransactionListResponse);
  }

  @Post()
  async create(
    @CurrentUser() user: User,
    @Body(new UnprocessableEntitySchemaPipe(createTransactionListSchema, 'Invalid body')) body: CreateTransactionListBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TransactionListResponse> {
    const result = await this.createTransactionList
      .execute({
        id: body.id,
        userId: user.id,
        name: body.name,
        icon: body.icon,
        color: body.color,
        description: body.description ?? null,
      })
      .catch(rethrowAsTransactionListHttpError);
    response.status(result.created ? HttpStatus.CREATED : HttpStatus.OK);
    return toTransactionListResponse(result.list);
  }

  @Get(':id')
  async findOne(@CurrentUser() user: User, @Param('id') listId: string): Promise<TransactionListDetailResponse> {
    const { list, role, breakdown } = await this.getTransactionList
      .execute({ userId: user.id, listId })
      .catch(rethrowAsTransactionListHttpError);
    return toTransactionListDetailResponse(list, role, breakdown);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async update(
    @CurrentUser() user: User,
    @Param('id') listId: string,
    @Body(new UnprocessableEntitySchemaPipe(updateTransactionListSchema, 'Invalid body')) body: UpdateTransactionListBody,
  ): Promise<void> {
    await this.updateTransactionList
      .execute({ userId: user.id, listId, changes: toTransactionListChanges(body) })
      .catch(rethrowAsTransactionListHttpError);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() user: User, @Param('id') listId: string): Promise<void> {
    await this.deleteTransactionList.execute({ userId: user.id, listId }).catch(rethrowAsTransactionListHttpError);
  }
}
