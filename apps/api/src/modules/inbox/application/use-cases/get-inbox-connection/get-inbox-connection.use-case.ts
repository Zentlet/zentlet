import { Injectable } from '@nestjs/common';

import { EmailInboxRepository } from '../../../domain/email-inbox/email-inbox.repository';
import { GmailConnectionRepository } from '../../../domain/gmail-connection/gmail-connection.repository';
import { GmailClient } from '../../../domain/gmail-client';
import { InboundMailbox } from '../../../domain/inbound-mailbox';
import { InboxSenderRepository } from '../../../domain/inbox-sender/inbox-sender.repository';
import type { InboxSender } from '../../../domain/inbox-sender/inbox-sender';
import { isTrustedRule } from '../../parsing/sender';
import type { InboxConnection } from './get-inbox-connection.output';

const isVisibleSender = (sender: InboxSender): boolean => sender.status === 'blocked' || isTrustedRule(sender);

@Injectable()
export class GetInboxConnectionUseCase {
  constructor(
    private readonly emailInboxRepository: EmailInboxRepository,
    private readonly inboxSenderRepository: InboxSenderRepository,
    private readonly gmailConnectionRepository: GmailConnectionRepository,
    private readonly inboundMailbox: InboundMailbox,
    private readonly gmailClient: GmailClient,
  ) {}

  async execute(userId: string): Promise<InboxConnection> {
    const [inbox, senders, gmailConnection] = await Promise.all([
      this.emailInboxRepository.findByUser(userId),
      this.inboxSenderRepository.findAll(userId),
      this.gmailConnectionRepository.findByUser(userId),
    ]);

    return {
      isAvailable: this.inboundMailbox.domain() !== null,
      inbox,
      visibleSenders: senders.filter(isVisibleSender),
      gmail: { isAvailable: this.gmailClient.isAvailable(), connection: gmailConnection },
    };
  }
}
