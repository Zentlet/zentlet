import type { TransactionListInvitePreview } from '../../../domain/transaction-list-invite/transaction-list-invite';

export type PreviewTransactionListInviteOutput = {
  invite: TransactionListInvitePreview;
  isMember: boolean;
};
