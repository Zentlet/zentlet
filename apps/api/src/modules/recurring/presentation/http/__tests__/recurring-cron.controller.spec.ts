import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { CronSecretGuard } from '../../../../../shared/presentation/http/cron-secret.guard';
import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { MaterializeDueTransactionsUseCase } from '../../../application/use-cases/materialize-due-transactions/materialize-due-transactions.use-case';
import { BudgetMonitorPort } from '../../../domain/budget-monitor.port';
import { PrivateListPort } from '../../../domain/private-list.port';
import type { RecurringTransaction } from '../../../domain/recurring-transaction/recurring-transaction';
import { RecurringTransactionRepository } from '../../../domain/recurring-transaction/recurring-transaction.repository';
import { UserTimezonePort } from '../../../domain/user-timezone.port';
import { RecordingBudgetMonitorAdapter } from '../../../infrastructure/budget-monitor/recording-budget-monitor.adapter';
import { InMemoryPrivateListAdapter } from '../../../infrastructure/private-list/in-memory-private-list.adapter';
import { InMemoryRecurringTransactionRepository } from '../../../infrastructure/recurring-transaction/in-memory-recurring-transaction.repository';
import { InMemoryUserTimezoneAdapter } from '../../../infrastructure/user-timezone/in-memory-user-timezone.adapter';
import { RecurringCronController } from '../recurring-cron.controller';

const CRON_SECRET = 'cron-secret-for-tests';
const RECURRING_ID = 'rec-1';
const LONG_OVERDUE = new Date('2020-01-06T00:00:00.000Z');

function overdueTemplate(): RecurringTransaction {
  const createdAt = new Date('2019-12-06T10:00:00.000Z');
  return {
    id: RECURRING_ID,
    userId: 'user-1',
    type: 'expense',
    amount: 45,
    description: 'Netflix',
    categoryId: 'category-1',
    frequency: 'ANNUAL',
    anchorDate: new Date('2019-01-06T00:00:00.000Z'),
    nextDueDate: LONG_OVERDUE,
    createdAt,
    updatedAt: createdAt,
  };
}

describe('RecurringCronController', () => {
  let testApp: HttpTestApp;
  let recurringTransactionRepository: InMemoryRecurringTransactionRepository;

  const cronRequest = () => request(testApp.app.getHttpServer()).get('/api/cron/recurring');

  beforeEach(async () => {
    recurringTransactionRepository = new InMemoryRecurringTransactionRepository();
    recurringTransactionRepository.seedTemplate(overdueTemplate(), 'list-1');

    testApp = await buildHttpTestApp({
      controllers: [RecurringCronController],
      providers: [
        MaterializeDueTransactionsUseCase,
        CronSecretGuard,
        { provide: ConfigService, useValue: new ConfigService({ CRON_SECRET }) },
        { provide: RecurringTransactionRepository, useValue: recurringTransactionRepository },
        { provide: UserTimezonePort, useValue: new InMemoryUserTimezoneAdapter() },
        { provide: PrivateListPort, useValue: new InMemoryPrivateListAdapter() },
        { provide: BudgetMonitorPort, useValue: new RecordingBudgetMonitorAdapter() },
        { provide: Logger, useClass: FakeLogger },
      ],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  it('rejects a call without a bearer secret with 401', async () => {
    const response = await cronRequest().expect(401);

    expect(response.body).toEqual({ message: 'Unauthorized' });
  });

  it('rejects a call with a wrong bearer secret with 401 and generates nothing', async () => {
    const generatedBefore = recurringTransactionRepository.occurrenceCount(RECURRING_ID);

    await cronRequest().set('Authorization', 'Bearer wrong').expect(401);

    expect(recurringTransactionRepository.occurrenceCount(RECURRING_ID)).toBe(generatedBefore);
  });

  it('generates the due occurrences with the right bearer secret and answers 200 with the totals', async () => {
    const generatedBefore = recurringTransactionRepository.occurrenceCount(RECURRING_ID);

    const response = await cronRequest().set('Authorization', `Bearer ${CRON_SECRET}`).expect(200);

    expect(response.body).toEqual({ created: expect.any(Number), failed: 0 });
    expect(response.body.created).toBeGreaterThan(0);
    expect(recurringTransactionRepository.occurrenceCount(RECURRING_ID)).toBe(generatedBefore + response.body.created);
  });
});
