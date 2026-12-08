import { forwardRef, Module } from '@nestjs/common';

import { BudgetModule } from '../budget/budget.module';
import { NotificationModule } from '../notification/notification.module';
import { RecurringModule } from '../recurring/recurring.module';
import { AssignTransactionListEntriesUseCase } from './application/use-cases/assign-transaction-list-entries/assign-transaction-list-entries.use-case';
import { DeleteTransactionListUseCase } from './application/use-cases/delete-transaction-list/delete-transaction-list.use-case';
import { EmailTransactionListInviteUseCase } from './application/use-cases/email-transaction-list-invite/email-transaction-list-invite.use-case';
import { GetTransactionListUseCase } from './application/use-cases/get-transaction-list/get-transaction-list.use-case';
import { GetTransactionUseCase } from './application/use-cases/get-transaction/get-transaction.use-case';
import { ListTransactionListEntriesUseCase } from './application/use-cases/list-transaction-list-entries/list-transaction-list-entries.use-case';
import { ListTransactionListInvitesUseCase } from './application/use-cases/list-transaction-list-invites/list-transaction-list-invites.use-case';
import { ListTransactionListsUseCase } from './application/use-cases/list-transaction-lists/list-transaction-lists.use-case';
import { PreviewTransactionListInviteUseCase } from './application/use-cases/preview-transaction-list-invite/preview-transaction-list-invite.use-case';
import { RemoveTransactionListEntryUseCase } from './application/use-cases/remove-transaction-list-entry/remove-transaction-list-entry.use-case';
import { SummarizeTransactionsByCategoryUseCase } from './application/use-cases/summarize-transactions-by-category/summarize-transactions-by-category.use-case';
import { UpdateTransactionListUseCase } from './application/use-cases/update-transaction-list/update-transaction-list.use-case';
import { AcceptTransactionListInviteUseCase } from './application/use-cases/accept-transaction-list-invite/accept-transaction-list-invite.use-case';
import { CreateTransactionListUseCase } from './application/use-cases/create-transaction-list/create-transaction-list.use-case';
import { CreateTransactionUseCase } from './application/use-cases/create-transaction/create-transaction.use-case';
import { DeleteTransactionUseCase } from './application/use-cases/delete-transaction/delete-transaction.use-case';
import { EnsurePrivateTransactionListUseCase } from './application/use-cases/ensure-private-transaction-list/ensure-private-transaction-list.use-case';
import { HandOverTransactionListsUseCase } from './application/use-cases/hand-over-transaction-lists/hand-over-transaction-lists.use-case';
import { InviteToTransactionListUseCase } from './application/use-cases/invite-to-transaction-list/invite-to-transaction-list.use-case';
import { ListTransactionListMembersUseCase } from './application/use-cases/list-transaction-list-members/list-transaction-list-members.use-case';
import { ListTransactionsUseCase } from './application/use-cases/list-transactions/list-transactions.use-case';
import { RemoveTransactionListMemberUseCase } from './application/use-cases/remove-transaction-list-member/remove-transaction-list-member.use-case';
import { ScanReceiptUseCase } from './application/use-cases/scan-receipt/scan-receipt.use-case';
import { SuggestTransactionCategoryUseCase } from './application/use-cases/suggest-transaction-category/suggest-transaction-category.use-case';
import { RevokeTransactionListInviteUseCase } from './application/use-cases/revoke-transaction-list-invite/revoke-transaction-list-invite.use-case';
import { SummarizeTransactionsUseCase } from './application/use-cases/summarize-transactions/summarize-transactions.use-case';
import { TransferTransactionListOwnershipUseCase } from './application/use-cases/transfer-transaction-list-ownership/transfer-transaction-list-ownership.use-case';
import { UpdateTransactionListMemberRoleUseCase } from './application/use-cases/update-transaction-list-member-role/update-transaction-list-member-role.use-case';
import { UpdateTransactionUseCase } from './application/use-cases/update-transaction/update-transaction.use-case';
import { AccountCurrencyPort } from './domain/account-currency.port';
import { CategoryOwnershipPort } from './domain/category-ownership.port';
import { TransactionListInviteMailer } from './domain/transaction-list-invite/transaction-list-invite-mailer';
import { TransactionListInviteRepository } from './domain/transaction-list-invite/transaction-list-invite.repository';
import { TransactionListMemberRepository } from './domain/transaction-list-member/transaction-list-member.repository';
import { TransactionListNotifier } from './domain/transaction-list/transaction-list-notifier';
import { TransactionListRepository } from './domain/transaction-list/transaction-list.repository';
import { BudgetMonitorPort } from './domain/transaction/budget-monitor.port';
import { RecurringSeriesPort } from './domain/transaction/recurring-series.port';
import { TransactionRepository } from './domain/transaction/transaction.repository';
import { BudgetModuleMonitorAdapter } from './infrastructure/budget-monitor/budget-module-monitor.adapter';
import { PrismaAccountCurrencyAdapter } from './infrastructure/account-currency/prisma-account-currency.adapter';
import { PrismaCategoryOwnershipAdapter } from './infrastructure/prisma-category-ownership.adapter';
import { EmailTransactionListInviteMailer } from './infrastructure/transaction-list-invite/email-transaction-list-invite.mailer';
import { PrismaTransactionListInviteRepository } from './infrastructure/transaction-list-invite/prisma-transaction-list-invite.repository';
import { PrismaTransactionListMemberRepository } from './infrastructure/transaction-list-member/prisma-transaction-list-member.repository';
import { NotificationTransactionListNotifier } from './infrastructure/transaction-list/notification-transaction-list-notifier';
import { PrismaTransactionListRepository } from './infrastructure/transaction-list/prisma-transaction-list.repository';
import { RecurringModuleSeriesAdapter } from './infrastructure/recurring-series/recurring-module-series.adapter';
import { PrismaTransactionRepository } from './infrastructure/transaction/prisma-transaction.repository';
import { TransactionListEntryController } from './presentation/http/transaction-list-entry.controller';
import { TransactionListInviteTokenController } from './presentation/http/transaction-list-invite-token.controller';
import { TransactionListInviteController } from './presentation/http/transaction-list-invite.controller';
import { TransactionListMemberController } from './presentation/http/transaction-list-member.controller';
import { TransactionListController } from './presentation/http/transaction-list.controller';
import { TransactionAiController } from './presentation/http/transaction-ai.controller';
import { TransactionController } from './presentation/http/transaction.controller';

@Module({
  imports: [forwardRef(() => RecurringModule), forwardRef(() => BudgetModule), NotificationModule],
  controllers: [
    TransactionController,
    TransactionListController,
    TransactionListEntryController,
    TransactionListInviteController,
    TransactionListMemberController,
    TransactionListInviteTokenController,
    TransactionAiController,
  ],
  providers: [
    GetTransactionUseCase,
    SummarizeTransactionsByCategoryUseCase,
    ListTransactionListsUseCase,
    GetTransactionListUseCase,
    UpdateTransactionListUseCase,
    DeleteTransactionListUseCase,
    ListTransactionListEntriesUseCase,
    AssignTransactionListEntriesUseCase,
    RemoveTransactionListEntryUseCase,
    ListTransactionListInvitesUseCase,
    EmailTransactionListInviteUseCase,
    PreviewTransactionListInviteUseCase,
    CreateTransactionUseCase,
    UpdateTransactionUseCase,
    DeleteTransactionUseCase,
    ListTransactionsUseCase,
    SummarizeTransactionsUseCase,
    CreateTransactionListUseCase,
    InviteToTransactionListUseCase,
    AcceptTransactionListInviteUseCase,
    RevokeTransactionListInviteUseCase,
    ListTransactionListMembersUseCase,
    UpdateTransactionListMemberRoleUseCase,
    RemoveTransactionListMemberUseCase,
    TransferTransactionListOwnershipUseCase,
    HandOverTransactionListsUseCase,
    EnsurePrivateTransactionListUseCase,
    SuggestTransactionCategoryUseCase,
    ScanReceiptUseCase,
    { provide: TransactionRepository, useClass: PrismaTransactionRepository },
    { provide: TransactionListRepository, useClass: PrismaTransactionListRepository },
    { provide: TransactionListMemberRepository, useClass: PrismaTransactionListMemberRepository },
    { provide: TransactionListInviteRepository, useClass: PrismaTransactionListInviteRepository },
    { provide: CategoryOwnershipPort, useClass: PrismaCategoryOwnershipAdapter },
    { provide: AccountCurrencyPort, useClass: PrismaAccountCurrencyAdapter },
    { provide: TransactionListInviteMailer, useClass: EmailTransactionListInviteMailer },
    { provide: RecurringSeriesPort, useClass: RecurringModuleSeriesAdapter },
    { provide: BudgetMonitorPort, useClass: BudgetModuleMonitorAdapter },
    { provide: TransactionListNotifier, useClass: NotificationTransactionListNotifier },
  ],
  exports: [
    SummarizeTransactionsByCategoryUseCase,
    CreateTransactionUseCase,
    UpdateTransactionUseCase,
    DeleteTransactionUseCase,
    ListTransactionsUseCase,
    SummarizeTransactionsUseCase,
    CreateTransactionListUseCase,
    InviteToTransactionListUseCase,
    AcceptTransactionListInviteUseCase,
    RevokeTransactionListInviteUseCase,
    ListTransactionListMembersUseCase,
    UpdateTransactionListMemberRoleUseCase,
    RemoveTransactionListMemberUseCase,
    TransferTransactionListOwnershipUseCase,
    HandOverTransactionListsUseCase,
    EnsurePrivateTransactionListUseCase,
  ],
})
export class TransactionModule {}
