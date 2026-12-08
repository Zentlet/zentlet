import { Injectable } from '@nestjs/common';

import { CategoryOwnershipPort } from '../../../domain/category-ownership.port';
import { RecurringTransactionRepository } from '../../../domain/recurring-transaction/recurring-transaction.repository';
import { calendarDateIn, nextOccurrenceAfter, toUtcDateOnly } from '../../../domain/recurring-transaction/schedule';
import { CategoryNotOwnedError, InvalidRecurringAmountError } from '../../../domain/recurring.errors';
import { UserTimezonePort } from '../../../domain/user-timezone.port';
import type { StartRecurringSeriesInput } from './start-recurring-series.input';
import type { StartRecurringSeriesOutput } from './start-recurring-series.output';

@Injectable()
export class StartRecurringSeriesUseCase {
  constructor(
    private readonly recurringTransactionRepository: RecurringTransactionRepository,
    private readonly categoryOwnership: CategoryOwnershipPort,
    private readonly userTimezone: UserTimezonePort,
  ) {}

  async execute(input: StartRecurringSeriesInput): Promise<StartRecurringSeriesOutput> {
    if (!(input.amount > 0)) {
      throw new InvalidRecurringAmountError(input.amount);
    }

    const ownsCategory = await this.categoryOwnership.belongsToUser(input.categoryId, input.userId);
    if (!ownsCategory) {
      throw new CategoryNotOwnedError(input.categoryId);
    }

    const now = new Date();
    const anchorDate = toUtcDateOnly(input.anchorDate);
    const userToday = calendarDateIn(await this.userTimezone.timezoneOf(input.userId), now);
    const searchFromLaterOfAnchorAndToday = anchorDate.getTime() > userToday.getTime() ? anchorDate : userToday;
    const nextDueDate = nextOccurrenceAfter(anchorDate, input.frequency, searchFromLaterOfAnchorAndToday);

    return this.recurringTransactionRepository.startSeries({
      id: input.id ?? crypto.randomUUID(),
      userId: input.userId,
      type: input.type,
      amount: input.amount,
      description: input.description ?? null,
      categoryId: input.categoryId,
      frequency: input.frequency,
      anchorDate,
      nextDueDate,
      createdAt: now,
      updatedAt: now,
      firstTransaction: {
        id: input.firstTransactionId ?? crypto.randomUUID(),
        listId: input.listId,
        reference: input.reference ?? null,
      },
    });
  }
}
