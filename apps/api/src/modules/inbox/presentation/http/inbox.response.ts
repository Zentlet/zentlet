import type { InboxConnection } from '../../application/use-cases/get-inbox-connection/get-inbox-connection.output';
import type { RecordedTransaction } from '../../domain/inbox-ledger';
import type { InboxSender, SenderOrigin, SenderStatus } from '../../domain/inbox-sender/inbox-sender';
import type { InboxTransaction, TransactionType } from '../../domain/inbox-transaction/inbox-transaction';

const ISO_DATE_LENGTH = 10;

export type InboxItemResponse = {
  id: string;
  bank: string | null;
  senderAddress: string;
  subject: string;
  isVerified: boolean;
  isNewSender: boolean;
  isLearned: boolean;
  type: TransactionType;
  amount: number | null;
  currency: string | null;
  merchant: string | null;
  description: string;
  categoryId: string | null;
  transactionDate: string;
  cardLast4: string | null;
  duplicateOfId: string | null;
  receivedAt: string;
};

export type InboxSenderResponse = {
  id: string;
  address: string;
  status: SenderStatus;
  origin: SenderOrigin;
  acceptedCount: number;
};

export type InboxConnectionResponse = {
  isAvailable: boolean;
  address: string | null;
  verificationCode: string | null;
  verificationUrl: string | null;
  lastReceivedAt: string | null;
  senders: InboxSenderResponse[];
  gmail: {
    isAvailable: boolean;
    email: string | null;
    status: string | null;
  };
};

export type AcceptedTransactionResponse = {
  id: string;
  description: string;
  amount: number;
  type: TransactionType;
  categoryId: string;
  transactionDate: string;
  reference: string | null;
  recurringTransactionId: string | null;
  listId: string | null;
};

const toISODate = (date: Date): string => date.toISOString().slice(0, ISO_DATE_LENGTH);

export function toInboxItemResponse(item: InboxTransaction): InboxItemResponse {
  return {
    id: item.id,
    bank: item.bank,
    senderAddress: item.senderAddress,
    subject: item.subject,
    isVerified: item.isVerified,
    isNewSender: item.isNewSender,
    isLearned: item.isLearned,
    type: item.type,
    amount: item.amount,
    currency: item.currency,
    merchant: item.merchant,
    description: item.description,
    categoryId: item.categoryId,
    transactionDate: toISODate(item.transactionDate),
    cardLast4: item.cardLast4,
    duplicateOfId: item.duplicateOfId,
    receivedAt: item.receivedAt.toISOString(),
  };
}

export function toInboxSenderResponse(sender: InboxSender): InboxSenderResponse {
  return {
    id: sender.id,
    address: sender.address,
    status: sender.status,
    origin: sender.origin,
    acceptedCount: sender.acceptedCount,
  };
}

export function toInboxConnectionResponse({ isAvailable, inbox, visibleSenders, gmail }: InboxConnection): InboxConnectionResponse {
  return {
    isAvailable,
    address: inbox?.address ?? null,
    verificationCode: inbox?.verificationCode ?? null,
    verificationUrl: inbox?.verificationUrl ?? null,
    lastReceivedAt: inbox?.lastReceivedAt?.toISOString() ?? null,
    senders: visibleSenders.map(toInboxSenderResponse),
    gmail: {
      isAvailable: gmail.isAvailable,
      email: gmail.connection?.email ?? null,
      status: gmail.connection?.status ?? null,
    },
  };
}

export function toAcceptedTransactionResponse(transaction: RecordedTransaction): AcceptedTransactionResponse {
  return {
    id: transaction.id,
    description: transaction.description ?? '',
    amount: transaction.amount,
    type: transaction.type,
    categoryId: transaction.categoryId,
    transactionDate: toISODate(transaction.transactionDate),
    reference: transaction.reference,
    recurringTransactionId: transaction.recurringTransactionId,
    listId: transaction.listId,
  };
}
