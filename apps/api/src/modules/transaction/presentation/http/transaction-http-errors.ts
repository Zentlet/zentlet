import { HttpException, HttpStatus } from '@nestjs/common';

import {
  CategoryNotOwnedError,
  InvalidTransactionCursorError,
  TransactionIdTakenError,
  TransactionNotFoundError,
} from '../../domain/transaction/transaction.errors';
import {
  TransactionListCurrencyMismatchError,
  TransactionListForbiddenError,
  TransactionListIdTakenError,
  TransactionListInviteEmailFailedError,
  TransactionListInviteInvalidError,
  TransactionListMembershipNotFoundError,
  TransactionListNotFoundError,
  TransactionListOwnerCannotLeaveError,
  TransactionListPrivateError,
  TransactionListTransactionNotFoundError,
} from '../../domain/transaction-list.errors';

type DomainErrorClass = abstract new (...args: never[]) => Error;

type ErrorResponse = readonly [errorClass: DomainErrorClass, message: string, status: HttpStatus];

const TRANSACTION_ERROR_RESPONSES: readonly ErrorResponse[] = [
  [TransactionNotFoundError, 'Transaction not found', HttpStatus.NOT_FOUND],
  [CategoryNotOwnedError, 'Category not found', HttpStatus.UNPROCESSABLE_ENTITY],
  [TransactionIdTakenError, 'Transaction id already in use', HttpStatus.CONFLICT],
  [InvalidTransactionCursorError, 'Invalid cursor', HttpStatus.UNPROCESSABLE_ENTITY],
];

const TRANSACTION_LIST_ERROR_RESPONSES: readonly ErrorResponse[] = [
  [TransactionListNotFoundError, 'List not found', HttpStatus.NOT_FOUND],
  [TransactionListForbiddenError, 'Not allowed in this list', HttpStatus.FORBIDDEN],
  [TransactionListPrivateError, 'Not allowed in this list', HttpStatus.FORBIDDEN],
  [TransactionListIdTakenError, 'List id already in use', HttpStatus.CONFLICT],
  [InvalidTransactionCursorError, 'Invalid cursor', HttpStatus.UNPROCESSABLE_ENTITY],
  [TransactionListTransactionNotFoundError, 'Transaction not found', HttpStatus.UNPROCESSABLE_ENTITY],
  [TransactionListCurrencyMismatchError, 'List currency differs from your account currency', HttpStatus.CONFLICT],
  [TransactionListInviteInvalidError, 'Invite is invalid or expired', HttpStatus.GONE],
  [TransactionListMembershipNotFoundError, 'Member not found', HttpStatus.NOT_FOUND],
  [TransactionListOwnerCannotLeaveError, 'The owner cannot leave the list', HttpStatus.CONFLICT],
  [TransactionListInviteEmailFailedError, 'The invite email could not be sent', HttpStatus.BAD_GATEWAY],
];

function rethrowMatching(responses: readonly ErrorResponse[], error: unknown): never {
  const match = responses.find(([errorClass]) => error instanceof errorClass);
  if (!match) {
    throw error;
  }
  const [, message, status] = match;
  throw new HttpException({ message }, status);
}

export function rethrowAsTransactionHttpError(error: unknown): never {
  return rethrowMatching(TRANSACTION_ERROR_RESPONSES, error);
}

export function rethrowAsTransactionListHttpError(error: unknown): never {
  return rethrowMatching(TRANSACTION_LIST_ERROR_RESPONSES, error);
}

