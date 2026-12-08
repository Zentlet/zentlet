import type { TransactionListInviteRole } from '../../../domain/transaction-list-invite/transaction-list-invite';
import type { TransactionListInviteEmailLocale } from '../../../domain/transaction-list-invite/transaction-list-invite-mailer';

export type EmailTransactionListInviteInput = {
  userId: string;
  inviterName: string;
  listId: string;
  role: TransactionListInviteRole;
  email: string;
  locale: TransactionListInviteEmailLocale;
};
