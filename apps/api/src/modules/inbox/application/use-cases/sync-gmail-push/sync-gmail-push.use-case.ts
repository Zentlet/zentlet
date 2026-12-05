import { Injectable } from '@nestjs/common';

import { isActiveConnection } from '../../../domain/gmail-connection/gmail-connection';
import { GmailConnectionRepository } from '../../../domain/gmail-connection/gmail-connection.repository';
import { GmailSyncService, type GmailSyncOutcome } from '../../services/gmail-sync.service';

@Injectable()
export class SyncGmailPushUseCase {
  constructor(
    private readonly gmailConnectionRepository: GmailConnectionRepository,
    private readonly gmailSync: GmailSyncService,
  ) {}

  async execute(email: string): Promise<GmailSyncOutcome | 'unknown'> {
    const connection = await this.gmailConnectionRepository.findByEmail(email);
    if (!connection || !isActiveConnection(connection)) {
      return 'unknown';
    }
    return this.gmailSync.sync(connection);
  }
}
