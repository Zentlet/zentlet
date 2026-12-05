import { Module } from '@nestjs/common';

import { InviteTokenService } from './application/services/invite-token.service';
import { ListPlacementService } from './application/services/list-placement.service';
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
import { RevokeTransactionListInviteUseCase } from './application/use-cases/revoke-transaction-list-invite/revoke-transaction-list-invite.use-case';
import { SummarizeTransactionsUseCase } from './application/use-cases/summarize-transactions/summarize-transactions.use-case';
import { TransferTransactionListOwnershipUseCase } from './application/use-cases/transfer-transaction-list-ownership/transfer-transaction-list-ownership.use-case';
import { UpdateTransactionListMemberRoleUseCase } from './application/use-cases/update-transaction-list-member-role/update-transaction-list-member-role.use-case';
import { UpdateTransactionUseCase } from './application/use-cases/update-transaction/update-transaction.use-case';
import { CategoryOwnershipPort } from './domain/category-ownership.port';
import { TransactionListInviteRepository } from './domain/transaction-list-invite/transaction-list-invite.repository';
import { TransactionListMemberRepository } from './domain/transaction-list-member/transaction-list-member.repository';
import { TransactionListRepository } from './domain/transaction-list/transaction-list.repository';
import { TransactionRepository } from './domain/transaction/transaction.repository';
import { PrismaCategoryOwnershipAdapter } from './infrastructure/prisma-category-ownership.adapter';
import { PrismaTransactionListInviteRepository } from './infrastructure/transaction-list-invite/prisma-transaction-list-invite.repository';
import { PrismaTransactionListMemberRepository } from './infrastructure/transaction-list-member/prisma-transaction-list-member.repository';
import { PrismaTransactionListRepository } from './infrastructure/transaction-list/prisma-transaction-list.repository';
import { PrismaTransactionRepository } from './infrastructure/transaction/prisma-transaction.repository';

@Module({
  providers: [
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
    ListPlacementService,
    InviteTokenService,
    { provide: TransactionRepository, useClass: PrismaTransactionRepository },
    { provide: TransactionListRepository, useClass: PrismaTransactionListRepository },
    { provide: TransactionListMemberRepository, useClass: PrismaTransactionListMemberRepository },
    { provide: TransactionListInviteRepository, useClass: PrismaTransactionListInviteRepository },
    { provide: CategoryOwnershipPort, useClass: PrismaCategoryOwnershipAdapter },
  ],
  exports: [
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
