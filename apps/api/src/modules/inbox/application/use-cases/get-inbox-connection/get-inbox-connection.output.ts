import type { EmailInbox } from '../../../domain/email-inbox/email-inbox';
import type { GmailConnection } from '../../../domain/gmail-connection/gmail-connection';
import type { InboxSender } from '../../../domain/inbox-sender/inbox-sender';

export type InboxConnection = {
  isAvailable: boolean;
  inbox: EmailInbox | null;
  visibleSenders: InboxSender[];
  gmail: {
    isAvailable: boolean;
    connection: Pick<GmailConnection, 'email' | 'status'> | null;
  };
};
