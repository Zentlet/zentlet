import { Injectable } from '@nestjs/common';

import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { BudgetMonitorPort } from '../../../domain/budget-monitor.port';
import { PrivateListPort } from '../../../domain/private-list.port';
import type { OccurrenceDraft, RecurringTransaction } from '../../../domain/recurring-transaction/recurring-transaction';
import { RecurringTransactionRepository } from '../../../domain/recurring-transaction/recurring-transaction.repository';
import { MAX_OCCURRENCES_PER_RUN, calendarDateIn, dueDatesThrough } from '../../../domain/recurring-transaction/schedule';
import { UserTimezonePort } from '../../../domain/user-timezone.port';
import type { MaterializeDueTransactionsInput } from './materialize-due-transactions.input';
import type { MaterializeDueTransactionsOutput } from './materialize-due-transactions.output';

const FURTHEST_AHEAD_TIMEZONE = 'Pacific/Kiritimati';

@Injectable()
export class MaterializeDueTransactionsUseCase {
  constructor(
    private readonly recurringTransactionRepository: RecurringTransactionRepository,
    private readonly userTimezone: UserTimezonePort,
    private readonly privateList: PrivateListPort,
    private readonly budgetMonitor: BudgetMonitorPort,
    private readonly logger: Logger,
  ) {}

  async execute(input: MaterializeDueTransactionsInput = {}): Promise<MaterializeDueTransactionsOutput> {
    const now = input.now ?? new Date();
    const latestTodayAnywhere = calendarDateIn(FURTHEST_AHEAD_TIMEZONE, now);
    const dueTemplates = await this.recurringTransactionRepository.findDueBy(latestTodayAnywhere);

    const totals = { created: 0, failed: 0 };
    for (const template of dueTemplates) {
      try {
        totals.created += await this.materialize(template, now);
      } catch (error) {
        totals.failed += 1;
        this.logger.error(
          { userId: template.userId, recurringTransactionId: template.id, error },
          'recurring.materialize_failed',
        );
      }
    }

    return totals;
  }

  private async materialize(template: RecurringTransaction, now: Date): Promise<number> {
    const userToday = calendarDateIn(await this.userTimezone.timezoneOf(template.userId), now);
    const { dates, nextDueDate } = dueDatesThrough(template, userToday, MAX_OCCURRENCES_PER_RUN);
    if (dates.length === 0) {
      return 0;
    }

    const listId = await this.privateList.idFor(template.userId);
    const occurrences: OccurrenceDraft[] = dates.map((transactionDate) => ({
      userId: template.userId,
      type: template.type,
      amount: template.amount,
      description: template.description,
      categoryId: template.categoryId,
      transactionDate,
      recurringTransactionId: template.id,
      listId,
    }));

    const createdCount = await this.recurringTransactionRepository.recordOccurrences(
      template.id,
      occurrences,
      template.nextDueDate,
      nextDueDate,
    );

    const createdExpenses = createdCount > 0 && template.type === 'expense';
    if (createdExpenses) {
      this.budgetMonitor.scheduleCheck(template.userId, template.categoryId);
    }
    return createdCount;
  }
}
