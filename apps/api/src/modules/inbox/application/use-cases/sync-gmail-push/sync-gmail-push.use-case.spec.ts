import { describe, expect, it, vi } from 'vitest';

import type { GmailConnectionData } from '../../../domain/gmail-connection/gmail-connection';
import { InMemoryGmailConnectionRepository } from '../../../infrastructure/gmail-connection/in-memory-gmail-connection.repository';
import { InMemoryInboxSenderRepository } from '../../../infrastructure/inbox-sender/in-memory-inbox-sender.repository';
import { InMemoryInboxTransactionRepository } from '../../../infrastructure/inbox-transaction/in-memory-inbox-transaction.repository';
import { InMemoryMerchantRuleRepository } from '../../../infrastructure/merchant-rule/in-memory-merchant-rule.repository';
import { FakeUserCalendar } from '../../../infrastructure/user-calendar/fake-user-calendar';
import { FakeGmailClient } from '../../../infrastructure/gmail/fake-gmail-client';
import { FakeTokenCipher } from '../../../infrastructure/token-cipher/fake-token-cipher';
import { createFakeLogger } from '../../../infrastructure/fake-logger';
import { EmailIngestionService } from '../../services/email-ingestion.service';
import { GmailAccessService } from '../../services/gmail-access.service';
import { GmailSyncService } from '../../services/gmail-sync.service';
import { SyncGmailPushUseCase } from './sync-gmail-push.use-case';

const USER = 'user-1';
const connectionData: GmailConnectionData = { email: 'cesar@gmail.com', sealedRefreshToken: 'sealed', status: 'active', historyId: BigInt(1000), watchExpiresAt: new Date('2026-10-23') };

function setup() {
  const gmailConnectionRepository = new InMemoryGmailConnectionRepository();
  const client = new FakeGmailClient();
  const access = new GmailAccessService(gmailConnectionRepository, client, new FakeTokenCipher(), createFakeLogger());
  const ingestion = new EmailIngestionService(
    new InMemoryInboxTransactionRepository(),
    new InMemoryInboxSenderRepository(),
    new InMemoryMerchantRuleRepository(),
    new FakeUserCalendar(),
  );
  const sync = new GmailSyncService(gmailConnectionRepository, new InMemoryInboxSenderRepository(), client, access, ingestion, createFakeLogger());
  return { gmailConnectionRepository, sync, useCase: new SyncGmailPushUseCase(gmailConnectionRepository, sync) };
}

describe('SyncGmailPushUseCase', () => {
  it('syncs the active connection for the notified mailbox', async () => {
    const { gmailConnectionRepository, sync, useCase } = setup();
    await gmailConnectionRepository.save(USER, connectionData);
    const syncSpy = vi.spyOn(sync, 'sync');

    expect(await useCase.execute('cesar@gmail.com')).toBe('synced');
    expect(syncSpy).toHaveBeenCalled();
  });

  it('an email with no connection or a revoked one is unknown', async () => {
    const { gmailConnectionRepository, sync, useCase } = setup();
    await gmailConnectionRepository.save(USER, { ...connectionData, status: 'active' });
    await gmailConnectionRepository.markRevoked((await gmailConnectionRepository.findByUser(USER))!.id);
    const syncSpy = vi.spyOn(sync, 'sync');

    expect(await useCase.execute('missing@gmail.com')).toBe('unknown');
    expect(await useCase.execute('cesar@gmail.com')).toBe('unknown');
    expect(syncSpy).not.toHaveBeenCalled();
  });
});
