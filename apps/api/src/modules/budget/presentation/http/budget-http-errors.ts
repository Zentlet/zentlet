import { HttpException, HttpStatus } from '@nestjs/common';

import {
  AlertAboveLimitError,
  BudgetIdTakenError,
  BudgetNotFoundError,
  CategoryNotOwnedError,
  DuplicateBudgetError,
  InvalidPeriodStartError,
  LimitBeforeStartDateError,
  ListUnavailableForBudgetError,
  SinglePeriodLimitError,
} from '../../domain/budget.errors';

export const INVALID_PERIOD_START_MESSAGE = 'Invalid period start';

type BudgetDomainErrorClass = new (...args: never[]) => Error;

const BUDGET_HTTP_ERRORS: ReadonlyArray<readonly [BudgetDomainErrorClass, string, HttpStatus]> = [
  [BudgetNotFoundError, 'Budget not found', HttpStatus.NOT_FOUND],
  [BudgetIdTakenError, 'Budget id already in use', HttpStatus.CONFLICT],
  [CategoryNotOwnedError, 'Category not found', HttpStatus.UNPROCESSABLE_ENTITY],
  [ListUnavailableForBudgetError, 'List not found', HttpStatus.UNPROCESSABLE_ENTITY],
  [DuplicateBudgetError, 'Category already has a budget in this list', HttpStatus.CONFLICT],
  [AlertAboveLimitError, 'alerts: must be below the budget limit', HttpStatus.UNPROCESSABLE_ENTITY],
  [InvalidPeriodStartError, INVALID_PERIOD_START_MESSAGE, HttpStatus.UNPROCESSABLE_ENTITY],
  [LimitBeforeStartDateError, 'Limit before budget start', HttpStatus.UNPROCESSABLE_ENTITY],
  [SinglePeriodLimitError, 'One-time budget has a single period', HttpStatus.UNPROCESSABLE_ENTITY],
];

export function rethrowAsBudgetHttpError(error: unknown): never {
  const mapped = BUDGET_HTTP_ERRORS.find(([BudgetDomainError]) => error instanceof BudgetDomainError);
  if (!mapped) {
    throw error;
  }
  const [, message, status] = mapped;
  throw new HttpException({ message }, status);
}
