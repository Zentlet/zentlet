import { ConfigService } from '@nestjs/config';

import appConfig from '../../../../../config/app/app.config';
import type { AppConfig } from '../../../../../config/app/app-config.type';
import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { EmailIngestionService } from '../../../application/services/email-ingestion.service';
import { GmailAccessService } from '../../../application/services/gmail-access.service';
import { GmailSyncService } from '../../../application/services/gmail-sync.service';
import { AcceptInboxTransactionUseCase } from '../../../application/use-cases/accept-inbox-transaction/accept-inbox-transaction.use-case';
import { CompleteGmailConnectUseCase } from '../../../application/use-cases/complete-gmail-connect/complete-gmail-connect.use-case';
import { CreateEmailInboxUseCase } from '../../../application/use-cases/create-email-inbox/create-email-inbox.use-case';
import { DisconnectGmailUseCase } from '../../../application/use-cases/disconnect-gmail/disconnect-gmail.use-case';
import { DismissInboxTransactionUseCase } from '../../../application/use-cases/dismiss-inbox-transaction/dismiss-inbox-transaction.use-case';
import { GetInboxConnectionUseCase } from '../../../application/use-cases/get-inbox-connection/get-inbox-connection.use-case';
import { ListPendingInboxTransactionsUseCase } from '../../../application/use-cases/list-pending-inbox-transactions/list-pending-inbox-transactions.use-case';
import { ReceiveInboundEmailUseCase } from '../../../application/use-cases/receive-inbound-email/receive-inbound-email.use-case';
import { RemoveInboxSenderUseCase } from '../../../application/use-cases/remove-inbox-sender/remove-inbox-sender.use-case';
import { RenewGmailWatchesUseCase } from '../../../application/use-cases/renew-gmail-watches/renew-gmail-watches.use-case';
import { StartGmailConnectUseCase } from '../../../application/use-cases/start-gmail-connect/start-gmail-connect.use-case';
import { SyncGmailPushUseCase } from '../../../application/use-cases/sync-gmail-push/sync-gmail-push.use-case';
import { TrustInboxSenderUseCase } from '../../../application/use-cases/trust-inbox-sender/trust-inbox-sender.use-case';
import { EmailInboxRepository } from '../../../domain/email-inbox/email-inbox.repository';
import { GmailClient } from '../../../domain/gmail-client';
import { GmailConnectionRepository } from '../../../domain/gmail-connection/gmail-connection.repository';
import { InboundMailbox } from '../../../domain/inbound-mailbox';
import { InboxLedger } from '../../../domain/inbox-ledger';
import { InboxSenderRepository } from '../../../domain/inbox-sender/inbox-sender.repository';
import { InboxTransactionRepository } from '../../../domain/inbox-transaction/inbox-transaction.repository';
import type { NewInboxTransaction } from '../../../domain/inbox-transaction/inbox-transaction';
import { MerchantRuleRepository } from '../../../domain/merchant-rule/merchant-rule.repository';
import { TokenCipher } from '../../../domain/token-cipher';
import { UserCalendar } from '../../../domain/user-calendar';
import { InMemoryEmailInboxRepository } from '../../../infrastructure/email-inbox/in-memory-email-inbox.repository';
import { FakeGmailClient } from '../../../infrastructure/gmail/fake-gmail-client';
import { InMemoryGmailConnectionRepository } from '../../../infrastructure/gmail-connection/in-memory-gmail-connection.repository';
import { FakeInboundMailbox } from '../../../infrastructure/inbound-mailbox/fake-inbound-mailbox';
import { InMemoryInboxLedger } from '../../../infrastructure/inbox-ledger/in-memory-inbox-ledger';
import { InMemoryInboxSenderRepository } from '../../../infrastructure/inbox-sender/in-memory-inbox-sender.repository';
import { InMemoryInboxTransactionRepository } from '../../../infrastructure/inbox-transaction/in-memory-inbox-transaction.repository';
import { InMemoryMerchantRuleRepository } from '../../../infrastructure/merchant-rule/in-memory-merchant-rule.repository';
import { FakeTokenCipher } from '../../../infrastructure/token-cipher/fake-token-cipher';
import { FakeUserCalendar } from '../../../infrastructure/user-calendar/fake-user-calendar';
import { GmailOAuthController } from '../gmail-oauth.controller';
import { GmailWatchCronController } from '../gmail-watch-cron.controller';
import { InboxController } from '../inbox.controller';
import { InboxWebhooksController } from '../webhooks/inbox-webhooks.controller';

export const CRON_SECRET = 'cron-secret-for-tests';
export const GMAIL_PUSH_SECRET = 'gmail-push-secret-for-tests';
export const INBOUND_EMAIL_SECRET = 'inbound-email-secret-for-tests';
export const APP_URL = 'https://app.zentlet.test';

export type InboxHttpTestApp = HttpTestApp & {
  inboxTransactions: InMemoryInboxTransactionRepository;
  inboxSenders: InMemoryInboxSenderRepository;
  emailInboxes: InMemoryEmailInboxRepository;
  gmailConnections: InMemoryGmailConnectionRepository;
  inboxLedger: InMemoryInboxLedger;
  gmailClient: FakeGmailClient;
};

type InboxHttpTestAppOptions = {
  inboundEmailDomain?: string | null;
  secrets?: Record<string, string>;
  globalThrottleLimitPerMinute?: number;
};

const testAppConfig: AppConfig = {
  nodeEnv: 'test',
  port: 3001,
  apiBaseUrl: 'http://localhost:3001',
  logLevel: undefined,
  trustedOrigins: [],
  appUrl: APP_URL,
  trustProxyHops: 0,
  totpEncryptionKey: undefined,
  jwtSecret: 'inbox-test-app'.padEnd(32, 'x'),
};

const defaultSecrets = { CRON_SECRET, GMAIL_PUSH_SECRET, INBOUND_EMAIL_SECRET };

export async function buildInboxHttpTestApp(options: InboxHttpTestAppOptions = {}): Promise<InboxHttpTestApp> {
  const inboxTransactions = new InMemoryInboxTransactionRepository();
  const inboxSenders = new InMemoryInboxSenderRepository();
  const emailInboxes = new InMemoryEmailInboxRepository();
  const gmailConnections = new InMemoryGmailConnectionRepository();
  const inboxLedger = new InMemoryInboxLedger();
  const gmailClient = new FakeGmailClient();
  const inboundEmailDomain = options.inboundEmailDomain === undefined ? 'in.zentlet.test' : options.inboundEmailDomain;

  const testApp = await buildHttpTestApp({
    globalThrottleLimitPerMinute: options.globalThrottleLimitPerMinute,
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
      { provide: InboxTransactionRepository, useValue: inboxTransactions },
      { provide: InboxSenderRepository, useValue: inboxSenders },
      { provide: EmailInboxRepository, useValue: emailInboxes },
      { provide: GmailConnectionRepository, useValue: gmailConnections },
      { provide: MerchantRuleRepository, useValue: new InMemoryMerchantRuleRepository() },
      { provide: InboxLedger, useValue: inboxLedger },
      { provide: GmailClient, useValue: gmailClient },
      { provide: TokenCipher, useValue: new FakeTokenCipher() },
      { provide: InboundMailbox, useValue: new FakeInboundMailbox(inboundEmailDomain) },
      { provide: UserCalendar, useValue: new FakeUserCalendar() },
      { provide: Logger, useClass: FakeLogger },
      { provide: ConfigService, useValue: new ConfigService(options.secrets ?? defaultSecrets) },
      { provide: appConfig.KEY, useValue: testAppConfig },
    ],
  });

  return { ...testApp, inboxTransactions, inboxSenders, emailInboxes, gmailConnections, inboxLedger, gmailClient };
}

export function pendingInboxTransaction(overrides: Partial<NewInboxTransaction> = {}): NewInboxTransaction {
  return {
    userId: 'user-1',
    externalId: `message-${crypto.randomUUID()}`,
    senderAddress: 'alerts@shop.pe',
    bank: null,
    subject: 'Consumo',
    parser: 'generic',
    isVerified: false,
    isNewSender: true,
    type: 'expense',
    amount: 14.5,
    currency: 'PEN',
    merchant: 'IKF A53',
    description: 'IKF A53',
    categoryId: null,
    isLearned: false,
    transactionDate: new Date('2026-09-24'),
    cardLast4: null,
    reference: '576278',
    duplicateOfId: null,
    receivedAt: new Date('2026-09-25T04:55:00.000Z'),
    ...overrides,
  };
}

export async function seedPendingInboxTransaction(
  inboxTransactions: InMemoryInboxTransactionRepository,
  overrides: Partial<NewInboxTransaction> = {},
): Promise<string> {
  const item = pendingInboxTransaction(overrides);
  await inboxTransactions.insert(item);
  const pending = await inboxTransactions.findPending(item.userId);
  const seeded = pending.find((candidate) => candidate.externalId === item.externalId);
  if (!seeded) {
    throw new Error('Seeded inbox transaction was not stored');
  }
  return seeded.id;
}
