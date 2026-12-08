import { RateLimitService } from '../../../shared/infrastructure/rate-limit/rate-limit.service';
import { buildHttpTestApp, type HttpTestApp } from '../../../shared/testing/http-test-app';
import { AcceptTransactionListInviteUseCase } from '../application/use-cases/accept-transaction-list-invite/accept-transaction-list-invite.use-case';
import { AssignTransactionListEntriesUseCase } from '../application/use-cases/assign-transaction-list-entries/assign-transaction-list-entries.use-case';
import { CreateTransactionListUseCase } from '../application/use-cases/create-transaction-list/create-transaction-list.use-case';
import { CreateTransactionUseCase } from '../application/use-cases/create-transaction/create-transaction.use-case';
import { DeleteTransactionListUseCase } from '../application/use-cases/delete-transaction-list/delete-transaction-list.use-case';
import { DeleteTransactionUseCase } from '../application/use-cases/delete-transaction/delete-transaction.use-case';
import { EmailTransactionListInviteUseCase } from '../application/use-cases/email-transaction-list-invite/email-transaction-list-invite.use-case';
import { GetTransactionListUseCase } from '../application/use-cases/get-transaction-list/get-transaction-list.use-case';
import { GetTransactionUseCase } from '../application/use-cases/get-transaction/get-transaction.use-case';
import { InviteToTransactionListUseCase } from '../application/use-cases/invite-to-transaction-list/invite-to-transaction-list.use-case';
import { ListTransactionListEntriesUseCase } from '../application/use-cases/list-transaction-list-entries/list-transaction-list-entries.use-case';
import { ListTransactionListInvitesUseCase } from '../application/use-cases/list-transaction-list-invites/list-transaction-list-invites.use-case';
import { ListTransactionListsUseCase } from '../application/use-cases/list-transaction-lists/list-transaction-lists.use-case';
import { ListTransactionsUseCase } from '../application/use-cases/list-transactions/list-transactions.use-case';
import { PreviewTransactionListInviteUseCase } from '../application/use-cases/preview-transaction-list-invite/preview-transaction-list-invite.use-case';
import { RemoveTransactionListEntryUseCase } from '../application/use-cases/remove-transaction-list-entry/remove-transaction-list-entry.use-case';
import { RemoveTransactionListMemberUseCase } from '../application/use-cases/remove-transaction-list-member/remove-transaction-list-member.use-case';
import { RevokeTransactionListInviteUseCase } from '../application/use-cases/revoke-transaction-list-invite/revoke-transaction-list-invite.use-case';
import { SummarizeTransactionsByCategoryUseCase } from '../application/use-cases/summarize-transactions-by-category/summarize-transactions-by-category.use-case';
import { UpdateTransactionListMemberRoleUseCase } from '../application/use-cases/update-transaction-list-member-role/update-transaction-list-member-role.use-case';
import { UpdateTransactionListUseCase } from '../application/use-cases/update-transaction-list/update-transaction-list.use-case';
import { UpdateTransactionUseCase } from '../application/use-cases/update-transaction/update-transaction.use-case';
import { AccountCurrencyPort } from '../domain/account-currency.port';
import { CategoryOwnershipPort } from '../domain/category-ownership.port';
import { TransactionListInviteMailer } from '../domain/transaction-list-invite/transaction-list-invite-mailer';
import { TransactionListInviteRepository } from '../domain/transaction-list-invite/transaction-list-invite.repository';
import { TransactionListMemberRepository } from '../domain/transaction-list-member/transaction-list-member.repository';
import { TransactionListNotifier } from '../domain/transaction-list/transaction-list-notifier';
import { TransactionListRepository } from '../domain/transaction-list/transaction-list.repository';
import { BudgetMonitorPort } from '../domain/transaction/budget-monitor.port';
import { RecurringSeriesPort } from '../domain/transaction/recurring-series.port';
import { TransactionRepository } from '../domain/transaction/transaction.repository';
import { TransactionListEntryController } from '../presentation/http/transaction-list-entry.controller';
import { TransactionListInviteTokenController } from '../presentation/http/transaction-list-invite-token.controller';
import { TransactionListInviteController } from '../presentation/http/transaction-list-invite.controller';
import { TransactionListMemberController } from '../presentation/http/transaction-list-member.controller';
import { TransactionListController } from '../presentation/http/transaction-list.controller';
import { TransactionController } from '../presentation/http/transaction.controller';
import { buildInMemoryTransactionWorld, CountingRateLimitService, type InMemoryTransactionWorld } from './in-memory-transaction-world';

export type TransactionHttpTestApp = HttpTestApp & { world: InMemoryTransactionWorld };

export async function buildTransactionHttpTestApp(): Promise<TransactionHttpTestApp> {
  const world = buildInMemoryTransactionWorld();
  const testApp = await buildHttpTestApp({
    controllers: [
      TransactionController,
      TransactionListController,
      TransactionListEntryController,
      TransactionListInviteController,
      TransactionListMemberController,
      TransactionListInviteTokenController,
    ],
    providers: [
      ListTransactionsUseCase,
      SummarizeTransactionsByCategoryUseCase,
      GetTransactionUseCase,
      CreateTransactionUseCase,
      UpdateTransactionUseCase,
      DeleteTransactionUseCase,
      ListTransactionListsUseCase,
      CreateTransactionListUseCase,
      GetTransactionListUseCase,
      UpdateTransactionListUseCase,
      DeleteTransactionListUseCase,
      ListTransactionListEntriesUseCase,
      AssignTransactionListEntriesUseCase,
      RemoveTransactionListEntryUseCase,
      ListTransactionListInvitesUseCase,
      InviteToTransactionListUseCase,
      EmailTransactionListInviteUseCase,
      RevokeTransactionListInviteUseCase,
      UpdateTransactionListMemberRoleUseCase,
      RemoveTransactionListMemberUseCase,
      PreviewTransactionListInviteUseCase,
      AcceptTransactionListInviteUseCase,
      { provide: TransactionRepository, useValue: world.transactions },
      { provide: TransactionListRepository, useValue: world.lists },
      { provide: TransactionListMemberRepository, useValue: world.members },
      { provide: TransactionListInviteRepository, useValue: world.invites },
      { provide: AccountCurrencyPort, useValue: world.accountCurrency },
      { provide: CategoryOwnershipPort, useValue: world.categoryOwnership },
      { provide: TransactionListInviteMailer, useValue: world.inviteMailer },
      { provide: RecurringSeriesPort, useValue: world.recurringSeries },
      { provide: BudgetMonitorPort, useValue: world.budgetMonitor },
      { provide: TransactionListNotifier, useValue: world.listNotifier },
      { provide: RateLimitService, useValue: new CountingRateLimitService() },
    ],
  });
  return { ...testApp, world };
}
