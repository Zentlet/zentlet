import { Module } from '@nestjs/common';

import { TransactionModule } from '../transaction/index';
import { EmailIngestionService } from './application/services/email-ingestion.service';
import { GmailAccessService } from './application/services/gmail-access.service';
import { GmailSyncService } from './application/services/gmail-sync.service';
import { AcceptInboxTransactionUseCase } from './application/use-cases/accept-inbox-transaction/accept-inbox-transaction.use-case';
import { CompleteGmailConnectUseCase } from './application/use-cases/complete-gmail-connect/complete-gmail-connect.use-case';
import { CreateEmailInboxUseCase } from './application/use-cases/create-email-inbox/create-email-inbox.use-case';
import { DisconnectGmailUseCase } from './application/use-cases/disconnect-gmail/disconnect-gmail.use-case';
import { DismissInboxTransactionUseCase } from './application/use-cases/dismiss-inbox-transaction/dismiss-inbox-transaction.use-case';
import { GetInboxConnectionUseCase } from './application/use-cases/get-inbox-connection/get-inbox-connection.use-case';
import { ListPendingInboxTransactionsUseCase } from './application/use-cases/list-pending-inbox-transactions/list-pending-inbox-transactions.use-case';
import { ReceiveInboundEmailUseCase } from './application/use-cases/receive-inbound-email/receive-inbound-email.use-case';
import { RemoveInboxSenderUseCase } from './application/use-cases/remove-inbox-sender/remove-inbox-sender.use-case';
import { RenewGmailWatchesUseCase } from './application/use-cases/renew-gmail-watches/renew-gmail-watches.use-case';
import { StartGmailConnectUseCase } from './application/use-cases/start-gmail-connect/start-gmail-connect.use-case';
import { SyncGmailPushUseCase } from './application/use-cases/sync-gmail-push/sync-gmail-push.use-case';
import { TrustInboxSenderUseCase } from './application/use-cases/trust-inbox-sender/trust-inbox-sender.use-case';
import { EmailInboxRepository } from './domain/email-inbox/email-inbox.repository';
import { GmailClient } from './domain/gmail-client';
import { GmailConnectionRepository } from './domain/gmail-connection/gmail-connection.repository';
import { InboundMailbox } from './domain/inbound-mailbox';
import { InboxLedger } from './domain/inbox-ledger';
import { InboxSenderRepository } from './domain/inbox-sender/inbox-sender.repository';
import { InboxTransactionRepository } from './domain/inbox-transaction/inbox-transaction.repository';
import { MerchantRuleRepository } from './domain/merchant-rule/merchant-rule.repository';
import { TokenCipher } from './domain/token-cipher';
import { UserCalendar } from './domain/user-calendar';
import { PrismaEmailInboxRepository } from './infrastructure/email-inbox/prisma-email-inbox.repository';
import { FetchGmailClient } from './infrastructure/gmail/gmail-client.adapter';
import { PrismaGmailConnectionRepository } from './infrastructure/gmail-connection/prisma-gmail-connection.repository';
import { EnvInboundMailbox } from './infrastructure/inbound-mailbox/inbound-mailbox.adapter';
import { TransactionInboxLedger } from './infrastructure/inbox-ledger/transaction-inbox-ledger';
import { PrismaInboxSenderRepository } from './infrastructure/inbox-sender/prisma-inbox-sender.repository';
import { PrismaInboxTransactionRepository } from './infrastructure/inbox-transaction/prisma-inbox-transaction.repository';
import { PrismaMerchantRuleRepository } from './infrastructure/merchant-rule/prisma-merchant-rule.repository';
import { AesTokenCipher } from './infrastructure/token-cipher/token-cipher.adapter';
import { UtcUserCalendar } from './infrastructure/user-calendar/user-calendar.adapter';
import { GmailOAuthController } from './presentation/http/gmail-oauth.controller';
import { GmailWatchCronController } from './presentation/http/gmail-watch-cron.controller';
import { InboxController } from './presentation/http/inbox.controller';
import { InboxWebhooksController } from './presentation/http/webhooks/inbox-webhooks.controller';

@Module({
  imports: [TransactionModule],
  controllers: [InboxWebhooksController, GmailOAuthController, InboxController, GmailWatchCronController],
  providers: [
    EmailIngestionService,
    GmailAccessService,
    GmailSyncService,
    ListPendingInboxTransactionsUseCase,
    AcceptInboxTransactionUseCase,
    DismissInboxTransactionUseCase,
    TrustInboxSenderUseCase,
    RemoveInboxSenderUseCase,
    CreateEmailInboxUseCase,
    GetInboxConnectionUseCase,
    ReceiveInboundEmailUseCase,
    StartGmailConnectUseCase,
    CompleteGmailConnectUseCase,
    DisconnectGmailUseCase,
    SyncGmailPushUseCase,
    RenewGmailWatchesUseCase,
    { provide: EmailInboxRepository, useClass: PrismaEmailInboxRepository },
    { provide: GmailConnectionRepository, useClass: PrismaGmailConnectionRepository },
    { provide: InboxSenderRepository, useClass: PrismaInboxSenderRepository },
    { provide: InboxTransactionRepository, useClass: PrismaInboxTransactionRepository },
    { provide: MerchantRuleRepository, useClass: PrismaMerchantRuleRepository },
    { provide: GmailClient, useClass: FetchGmailClient },
    { provide: TokenCipher, useClass: AesTokenCipher },
    { provide: InboundMailbox, useClass: EnvInboundMailbox },
    { provide: UserCalendar, useClass: UtcUserCalendar },
    { provide: InboxLedger, useClass: TransactionInboxLedger },
  ],
  exports: [
    ListPendingInboxTransactionsUseCase,
    AcceptInboxTransactionUseCase,
    DismissInboxTransactionUseCase,
    TrustInboxSenderUseCase,
    RemoveInboxSenderUseCase,
    CreateEmailInboxUseCase,
    GetInboxConnectionUseCase,
    ReceiveInboundEmailUseCase,
    StartGmailConnectUseCase,
    CompleteGmailConnectUseCase,
    DisconnectGmailUseCase,
    SyncGmailPushUseCase,
    RenewGmailWatchesUseCase,
  ],
})
export class InboxModule {}
