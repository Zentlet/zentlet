import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ReceiveInboundEmailUseCase } from '../../../application/use-cases/receive-inbound-email/receive-inbound-email.use-case';
import { SyncGmailPushUseCase } from '../../../application/use-cases/sync-gmail-push/sync-gmail-push.use-case';
import { buildInboxHttpTestApp, GMAIL_PUSH_SECRET, INBOUND_EMAIL_SECRET, type InboxHttpTestApp } from './inbox-http-test-app';

const PUSH_PATH = '/api/inbox/gmail/push';
const POSTMARK_PATH = '/api/inbox/email/postmark';

const pushEnvelope = (emailAddress: string) => ({
  message: { data: Buffer.from(JSON.stringify({ emailAddress, historyId: 1100 })).toString('base64') },
});

const postmarkPayload = (recipient: string) => ({
  MessageID: 'message-1',
  From: 'alerts@unknown-shop.pe',
  OriginalRecipient: recipient,
  Subject: 'Consumo',
  TextBody: 'Consumo de S/ 14.50 en IKF A53',
  HtmlBody: '',
  Date: 'Thu, 25 Sep 2026 04:55:00 +0000',
  Headers: [],
});

const basicAuthorization = (password: string) => `Basic ${Buffer.from(`postmark:${password}`).toString('base64')}`;

describe('InboxWebhooksController', () => {
  let testApp: InboxHttpTestApp;

  beforeEach(async () => {
    testApp = await buildInboxHttpTestApp();
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('POST /api/inbox/gmail/push', () => {
    it('rejects a push without the token with 401 and never syncs', async () => {
      const sync = vi.spyOn(testApp.app.get(SyncGmailPushUseCase), 'execute');

      const response = await request(testApp.app.getHttpServer()).post(PUSH_PATH).send(pushEnvelope('cesar@gmail.com')).expect(401);

      expect(response.body).toEqual({ message: 'Unauthorized' });
      expect(sync).not.toHaveBeenCalled();
    });

    it('rejects a push with a wrong token with 401 and never syncs', async () => {
      const sync = vi.spyOn(testApp.app.get(SyncGmailPushUseCase), 'execute');

      await request(testApp.app.getHttpServer()).post(PUSH_PATH).query({ token: 'wrong' }).send(pushEnvelope('cesar@gmail.com')).expect(401);

      expect(sync).not.toHaveBeenCalled();
    });

    it('rejects every push with 401 when no push secret is configured', async () => {
      await testApp.app.close();
      testApp = await buildInboxHttpTestApp({ secrets: {} });
      const sync = vi.spyOn(testApp.app.get(SyncGmailPushUseCase), 'execute');

      await request(testApp.app.getHttpServer()).post(PUSH_PATH).query({ token: '' }).send(pushEnvelope('cesar@gmail.com')).expect(401);

      expect(sync).not.toHaveBeenCalled();
    });

    it('syncs the mailbox named in the envelope, lowercased, and answers 204', async () => {
      const sync = vi.spyOn(testApp.app.get(SyncGmailPushUseCase), 'execute');

      await request(testApp.app.getHttpServer()).post(PUSH_PATH).query({ token: GMAIL_PUSH_SECRET }).send(pushEnvelope('Cesar@Gmail.com')).expect(204);

      expect(sync).toHaveBeenCalledWith('cesar@gmail.com');
    });

    it('acknowledges an authentic push without a readable mailbox with 204 and does not sync', async () => {
      const sync = vi.spyOn(testApp.app.get(SyncGmailPushUseCase), 'execute');

      await request(testApp.app.getHttpServer()).post(PUSH_PATH).query({ token: GMAIL_PUSH_SECRET }).send({ message: { data: 'not-base64-json' } }).expect(204);

      expect(sync).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/inbox/email/:provider', () => {
    it('rejects a delivery without credentials with 401 and never ingests', async () => {
      const receive = vi.spyOn(testApp.app.get(ReceiveInboundEmailUseCase), 'execute');

      const response = await request(testApp.app.getHttpServer()).post(POSTMARK_PATH).send(postmarkPayload('x@in.zentlet.test')).expect(401);

      expect(response.body).toEqual({ message: 'Unauthorized' });
      expect(receive).not.toHaveBeenCalled();
    });

    it('rejects a wrong bearer secret and a wrong basic password with 401', async () => {
      const receive = vi.spyOn(testApp.app.get(ReceiveInboundEmailUseCase), 'execute');
      const server = testApp.app.getHttpServer();

      await request(server).post(POSTMARK_PATH).set('Authorization', 'Bearer wrong').send(postmarkPayload('x@in.zentlet.test')).expect(401);
      await request(server).post(POSTMARK_PATH).set('Authorization', basicAuthorization('wrong')).send(postmarkPayload('x@in.zentlet.test')).expect(401);

      expect(receive).not.toHaveBeenCalled();
    });

    it('rejects every delivery with 401 when no inbound secret is configured', async () => {
      await testApp.app.close();
      testApp = await buildInboxHttpTestApp({ secrets: {} });

      await request(testApp.app.getHttpServer()).post(POSTMARK_PATH).set('Authorization', 'Bearer ').send(postmarkPayload('x@in.zentlet.test')).expect(401);
    });

    it('accepts the secret as a basic-auth password and answers 200 with the outcome', async () => {
      const response = await request(testApp.app.getHttpServer())
        .post(POSTMARK_PATH)
        .set('Authorization', basicAuthorization(INBOUND_EMAIL_SECRET))
        .send(postmarkPayload('nobody@in.zentlet.test'))
        .expect(200);

      expect(response.body).toEqual({ outcome: 'unknown_recipient' });
    });

    it('ingests a delivery for a known forwarding address with a bearer secret', async () => {
      const inbox = await testApp.emailInboxes.insert('user-1', 'cesar.k3x9@in.zentlet.test');
      if (inbox === 'conflict') {
        throw new Error('Inbox address already taken');
      }
      const receive = vi.spyOn(testApp.app.get(ReceiveInboundEmailUseCase), 'execute');

      const response = await request(testApp.app.getHttpServer())
        .post(POSTMARK_PATH)
        .set('Authorization', `Bearer ${INBOUND_EMAIL_SECRET}`)
        .send(postmarkPayload('Cesar.K3x9@in.zentlet.test'))
        .expect(200);

      expect(response.body).toEqual({ outcome: expect.any(String) });
      expect(response.body).not.toEqual({ outcome: 'unknown_recipient' });
      expect(receive).toHaveBeenCalledWith(
        expect.objectContaining({ messageId: 'message-1', recipients: ['Cesar.K3x9@in.zentlet.test'], receivedAt: new Date('2026-09-25T04:55:00.000Z') }),
      );
    });

    it('answers 404 "Unsupported provider" for an unknown provider', async () => {
      const response = await request(testApp.app.getHttpServer())
        .post('/api/inbox/email/mailgun')
        .set('Authorization', `Bearer ${INBOUND_EMAIL_SECRET}`)
        .send(postmarkPayload('x@in.zentlet.test'))
        .expect(404);

      expect(response.body).toEqual({ message: 'Unsupported provider' });
    });

    it('routes /api/inbox/email/dismiss to the webhook, not to dismissing an item called "email"', async () => {
      const response = await request(testApp.app.getHttpServer())
        .post('/api/inbox/email/dismiss')
        .set('Authorization', `Bearer ${INBOUND_EMAIL_SECRET}`)
        .send(postmarkPayload('x@in.zentlet.test'))
        .expect(404);

      expect(response.body).toEqual({ message: 'Unsupported provider' });
    });

    it('answers 422 "Invalid payload" when the payload does not match the provider format', async () => {
      const receive = vi.spyOn(testApp.app.get(ReceiveInboundEmailUseCase), 'execute');

      const response = await request(testApp.app.getHttpServer())
        .post(POSTMARK_PATH)
        .set('Authorization', `Bearer ${INBOUND_EMAIL_SECRET}`)
        .send({ From: 'alerts@shop.pe' })
        .expect(422);

      expect(response.body).toEqual({ message: 'Invalid payload' });
      expect(receive).not.toHaveBeenCalled();
    });
  });

  it('never throttles the Gmail push or inbound email webhooks per IP', async () => {
    await testApp.app.close();
    testApp = await buildInboxHttpTestApp({ globalThrottleLimitPerMinute: 1 });
    const server = testApp.app.getHttpServer();

    await request(server).post(PUSH_PATH).send(pushEnvelope('cesar@gmail.com')).expect(401);
    await request(server).post(PUSH_PATH).send(pushEnvelope('cesar@gmail.com')).expect(401);
    await request(server).post(POSTMARK_PATH).send(postmarkPayload('x@in.zentlet.test')).expect(401);
  });
});
