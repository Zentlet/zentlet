import { HttpException, HttpStatus } from '@nestjs/common';

import { RecurringTransactionNotFoundError } from '../../domain/recurring.errors';

export function rethrowAsRecurringHttpError(error: unknown): never {
  if (error instanceof RecurringTransactionNotFoundError) {
    throw new HttpException({ message: 'Recurring transaction not found' }, HttpStatus.NOT_FOUND);
  }
  throw error;
}
