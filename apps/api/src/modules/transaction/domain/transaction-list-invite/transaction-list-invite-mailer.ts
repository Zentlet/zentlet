export type TransactionListInviteEmailLocale = 'es' | 'en';

export type TransactionListInviteEmail = {
  to: string;
  token: string;
  inviterName: string;
  listName: string;
  locale: TransactionListInviteEmailLocale;
};

export abstract class TransactionListInviteMailer {
  abstract send(email: TransactionListInviteEmail): Promise<boolean>;
}
