import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildInboxHttpTestApp, CRON_SECRET, type InboxHttpTestApp } from './inbox-http-test-app';

const CRON_PATH = '/api/cron/gmail-watch';

describe('GmailWatchCronController', () => {
  let testApp: InboxHttpTestApp;

  beforeEach(async () => {
    testApp = await buildInboxHttpTestApp();
    testApp.gmailConnections.seed({
      id: 'connection-1',
      userId: 'user-1',
      email: 'cesar@gmail.com',
      sealedRefreshToken: 'sealed:refresh-1',
      status: 'active',
      historyId: BigInt(900),
      watchExpiresAt: new Date('2026-10-01'),
      lastSyncedAt: null,
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  it('rejects a call without a bearer secret with 401 and renews nothing', async () => {
    const response = await request(testApp.app.getHttpServer()).get(CRON_PATH).expect(401);

    expect(response.body).toEqual({ message: 'Unauthorized' });
    expect(testApp.gmailClient.watch).not.toHaveBeenCalled();
  });

  it('rejects a call with a wrong bearer secret with 401 and renews nothing', async () => {
    await request(testApp.app.getHttpServer()).get(CRON_PATH).set('Authorization', 'Bearer wrong').expect(401);

    expect(testApp.gmailClient.watch).not.toHaveBeenCalled();
  });

  it('renews every active watch and answers with the totals', async () => {
    const response = await request(testApp.app.getHttpServer()).get(CRON_PATH).set('Authorization', `Bearer ${CRON_SECRET}`).expect(200);

    expect(response.body).toEqual({ renewed: 1, failed: 0 });
    expect(await testApp.gmailConnections.findByUser('user-1')).toMatchObject({ watchExpiresAt: new Date('2026-10-23') });
  });
});
