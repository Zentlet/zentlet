import { CurrentUser } from '@nestjs/authentication';
import { Controller, Delete, Get, HttpCode, HttpStatus, Param } from '@nestjs/common';

import type { User } from '../../../user/domain/user';
import { GetRecurringTransactionUseCase } from '../../application/use-cases/get-recurring-transaction/get-recurring-transaction.use-case';
import { StopRecurringTransactionUseCase } from '../../application/use-cases/stop-recurring-transaction/stop-recurring-transaction.use-case';
import { rethrowAsRecurringHttpError } from './recurring-http-errors';
import { type RecurringTransactionResponse, toRecurringTransactionResponse } from './recurring-transaction.response';

@Controller('api/recurring-transaction')
export class RecurringTransactionController {
  constructor(
    private readonly getRecurringTransaction: GetRecurringTransactionUseCase,
    private readonly stopRecurringTransaction: StopRecurringTransactionUseCase,
  ) {}

  @Get(':id')
  async get(@CurrentUser() user: User, @Param('id') id: string): Promise<RecurringTransactionResponse> {
    const recurringTransaction = await this.getRecurringTransaction
      .execute({ id, userId: user.id })
      .catch(rethrowAsRecurringHttpError);
    return toRecurringTransactionResponse(recurringTransaction);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async stop(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    await this.stopRecurringTransaction.execute({ id, userId: user.id }).catch(rethrowAsRecurringHttpError);
  }
}
