import { createHmac } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BackgroundRunner, type BackgroundTask } from '../../../../../shared/infrastructure/background/background-runner';
import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import {
  HandleIncomingMessageUseCase,
  type HandleIncomingMessageOutcome,
} from '../../../application/use-cases/handle-incoming-message/handle-incoming-message.use-case';
import type { HandleIncomingMessageInput } from '../../../application/use-cases/handle-incoming-message/handle-incoming-message.input';
import { ConfiguredWhatsappChannel } from '../../../infrastructure/whatsapp-channel/configured-whatsapp-channel';
import { WhatsappWebhookController } from '../whatsapp-webhook.controller';

const WEBHOOK_PATH = '/api/whatsapp/webhook';
const APP_SECRET = 'app-secret-for-tests';
const VERIFY_TOKEN = 'verify-token-for-tests';
const PHONE_NUMBER_ID = '1234567890';
const SENDER_PHONE = '51987654321';

const CONFIGURED_WHATSAPP = {
  WHATSAPP_ACCESS_TOKEN: 'access-token-for-tests',
  WHATSAPP_PHONE_NUMBER_ID: PHONE_NUMBER_ID,
  WHATSAPP_APP_SECRET: APP_SECRET,
  WHATSAPP_VERIFY_TOKEN: VERIFY_TOKEN,
  WHATSAPP_BUSINESS_PHONE: '+51 999 888 777',
};

const sign = (rawBody: string, secret = APP_SECRET) =>
  `sha256=${createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex')}`;

type InboundMessage = Record<string, unknown>;

const textMessage = (id: string, text: string): InboundMessage => ({
  id,
  from: SENDER_PHONE,
  type: 'text',
  text: { body: text },
});

const webhookPayload = (messages: InboundMessage[], phoneNumberId = PHONE_NUMBER_ID) => ({
  object: 'whatsapp_business_account',
  entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: phoneNumberId }, messages } }] }],
});

class DeferredBackgroundRunner extends BackgroundRunner {
  private readonly pending: BackgroundTask[] = [];

  run(task: BackgroundTask): void {
    this.pending.push(task);
  }

  get pendingCount(): number {
    return this.pending.length;
  }

  async runPending(): Promise<void> {
    for (const task of this.pending.splice(0)) {
      await task();
    }
  }
}

type WebhookTestApp = HttpTestApp & {
  handledMessages: ReturnType<typeof vi.fn<(input: HandleIncomingMessageInput) => Promise<HandleIncomingMessageOutcome>>>;
  backgroundRunner: DeferredBackgroundRunner;
};

async function buildWebhookTestApp(
  configValues: Record<string, string>,
  globalThrottleLimitPerMinute?: number,
): Promise<WebhookTestApp> {
  const handledMessages = vi.fn<(input: HandleIncomingMessageInput) => Promise<HandleIncomingMessageOutcome>>();
  handledMessages.mockResolvedValue('recorded');
  const backgroundRunner = new DeferredBackgroundRunner();
  const testApp = await buildHttpTestApp({
    globalThrottleLimitPerMinute,
    controllers: [WhatsappWebhookController],
    providers: [
      ConfiguredWhatsappChannel,
      { provide: ConfigService, useValue: new ConfigService(configValues) },
      { provide: HandleIncomingMessageUseCase, useValue: { execute: handledMessages } },
      { provide: BackgroundRunner, useValue: backgroundRunner },
      { provide: Logger, useValue: new FakeLogger() },
    ],
  });
  return { ...testApp, handledMessages, backgroundRunner };
}

function postWebhook(testApp: HttpTestApp, rawBody: string, signature?: string) {
  const call = request(testApp.app.getHttpServer()).post(WEBHOOK_PATH).set('Content-Type', 'application/json');
  return (signature === undefined ? call : call.set('x-hub-signature-256', signature)).send(rawBody);
}

describe('WhatsappWebhookController', () => {
  let testApp: WebhookTestApp;

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('GET api/whatsapp/webhook (Meta subscription challenge)', () => {
    it('echoes the challenge as plain text when the mode is subscribe and the verify token matches', async () => {
      testApp = await buildWebhookTestApp(CONFIGURED_WHATSAPP);

      const response = await request(testApp.app.getHttpServer())
        .get(WEBHOOK_PATH)
        .query({ 'hub.mode': 'subscribe', 'hub.verify_token': VERIFY_TOKEN, 'hub.challenge': '1158201444' })
        .expect(200);

      expect(response.headers['content-type']).toBe('text/plain');
      expect(response.text).toBe('1158201444');
    });

    it('answers 403 Forbidden for a wrong verify token or a mode other than subscribe', async () => {
      testApp = await buildWebhookTestApp(CONFIGURED_WHATSAPP);
      const server = testApp.app.getHttpServer();

      const wrongToken = await request(server)
        .get(WEBHOOK_PATH)
        .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'wrong-token', 'hub.challenge': '1' })
        .expect(403);
      const wrongMode = await request(server)
        .get(WEBHOOK_PATH)
        .query({ 'hub.mode': 'unsubscribe', 'hub.verify_token': VERIFY_TOKEN, 'hub.challenge': '1' })
        .expect(403);
      const missingToken = await request(server)
        .get(WEBHOOK_PATH)
        .query({ 'hub.mode': 'subscribe', 'hub.challenge': '1' })
        .expect(403);

      expect(wrongToken.body).toEqual({ message: 'Forbidden' });
      expect(wrongMode.body).toEqual({ message: 'Forbidden' });
      expect(missingToken.body).toEqual({ message: 'Forbidden' });
    });

    it('answers 404 when WhatsApp is not configured', async () => {
      const { WHATSAPP_VERIFY_TOKEN: _verifyToken, ...withoutVerifyToken } = CONFIGURED_WHATSAPP;
      testApp = await buildWebhookTestApp(withoutVerifyToken);

      const response = await request(testApp.app.getHttpServer())
        .get(WEBHOOK_PATH)
        .query({ 'hub.mode': 'subscribe', 'hub.verify_token': VERIFY_TOKEN, 'hub.challenge': '1' })
        .expect(404);

      expect(response.body).toEqual({ message: 'WhatsApp is not available' });
    });
  });

  describe('POST api/whatsapp/webhook (signed inbound messages)', () => {
    it('is never throttled per IP, so Meta retries are not answered with 429', async () => {
      testApp = await buildWebhookTestApp(CONFIGURED_WHATSAPP, 1);
      const rawBody = JSON.stringify(webhookPayload([textMessage('wamid.1', 'lunch 25')]));

      await postWebhook(testApp, rawBody, sign(rawBody)).expect(200);
      await postWebhook(testApp, rawBody, sign(rawBody)).expect(200);
    });

    it('acknowledges a correctly signed payload first and hands each text message to the use case afterwards', async () => {
      testApp = await buildWebhookTestApp(CONFIGURED_WHATSAPP);
      const rawBody = JSON.stringify(webhookPayload([textMessage('wamid.1', 'lunch 25'), textMessage('wamid.2', 'taxi 10')]));

      const response = await postWebhook(testApp, rawBody, sign(rawBody)).expect(200);

      expect(response.body).toEqual({ received: 2 });
      expect(testApp.handledMessages).not.toHaveBeenCalled();

      await testApp.backgroundRunner.runPending();

      expect(testApp.handledMessages.mock.calls).toEqual([
        [{ id: 'wamid.1', phone: SENDER_PHONE, kind: 'text', text: 'lunch 25' }],
        [{ id: 'wamid.2', phone: SENDER_PHONE, kind: 'text', text: 'taxi 10' }],
      ]);
    });

    it('verifies the signature over the exact raw bytes, whitespace included', async () => {
      testApp = await buildWebhookTestApp(CONFIGURED_WHATSAPP);
      const payload = webhookPayload([textMessage('wamid.1', 'café 25')]);
      const prettyRawBody = JSON.stringify(payload, null, 2);

      const signedOverPrettyBytes = await postWebhook(testApp, prettyRawBody, sign(prettyRawBody)).expect(200);
      const signedOverCompactBytes = await postWebhook(testApp, prettyRawBody, sign(JSON.stringify(payload))).expect(401);

      expect(signedOverPrettyBytes.body).toEqual({ received: 1 });
      expect(signedOverCompactBytes.body).toEqual({ message: 'Unauthorized' });
      await testApp.backgroundRunner.runPending();
      expect(testApp.handledMessages).toHaveBeenCalledTimes(1);
      expect(testApp.handledMessages).toHaveBeenCalledWith({ id: 'wamid.1', phone: SENDER_PHONE, kind: 'text', text: 'café 25' });
    });

    it('answers 401 Unauthorized and never reaches the use case without a valid signature', async () => {
      testApp = await buildWebhookTestApp(CONFIGURED_WHATSAPP);
      const rawBody = JSON.stringify(webhookPayload([textMessage('wamid.1', 'lunch 25')]));

      const missing = await postWebhook(testApp, rawBody).expect(401);
      const malformed = await postWebhook(testApp, rawBody, 'not-a-signature').expect(401);
      const otherSecret = await postWebhook(testApp, rawBody, sign(rawBody, 'attacker-secret')).expect(401);

      expect([missing.body, malformed.body, otherSecret.body]).toEqual([
        { message: 'Unauthorized' },
        { message: 'Unauthorized' },
        { message: 'Unauthorized' },
      ]);
      expect(testApp.backgroundRunner.pendingCount).toBe(0);
      expect(testApp.handledMessages).not.toHaveBeenCalled();
    });

    it('fails closed with 404 when the app secret is not configured, even for a request signed with an empty secret', async () => {
      const { WHATSAPP_APP_SECRET: _appSecret, ...withoutAppSecret } = CONFIGURED_WHATSAPP;
      testApp = await buildWebhookTestApp(withoutAppSecret);
      const rawBody = JSON.stringify(webhookPayload([textMessage('wamid.1', 'lunch 25')]));

      const response = await postWebhook(testApp, rawBody, sign(rawBody, '')).expect(404);

      expect(response.body).toEqual({ message: 'WhatsApp is not available' });
      expect(testApp.backgroundRunner.pendingCount).toBe(0);
      expect(testApp.handledMessages).not.toHaveBeenCalled();
    });

    it('ignores messages addressed to another business phone number', async () => {
      testApp = await buildWebhookTestApp(CONFIGURED_WHATSAPP);
      const rawBody = JSON.stringify(webhookPayload([textMessage('wamid.1', 'lunch 25')], 'another-phone-number-id'));

      const response = await postWebhook(testApp, rawBody, sign(rawBody)).expect(200);

      expect(response.body).toEqual({ received: 0 });
      expect(testApp.backgroundRunner.pendingCount).toBe(0);
    });

    it('counts a signed payload that is not a WhatsApp webhook as zero received messages', async () => {
      testApp = await buildWebhookTestApp(CONFIGURED_WHATSAPP);
      const rawBody = JSON.stringify({ object: 'page', entry: [] });

      const response = await postWebhook(testApp, rawBody, sign(rawBody)).expect(200);

      expect(response.body).toEqual({ received: 0 });
      expect(testApp.backgroundRunner.pendingCount).toBe(0);
    });

    it('hands every message type to the use case in arrival order, the way apps/web reads them', async () => {
      testApp = await buildWebhookTestApp(CONFIGURED_WHATSAPP);
      const inbound: InboundMessage[] = [
        textMessage('wamid.text', 'lunch 25'),
        { id: 'wamid.button', from: SENDER_PHONE, type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'undo:tx-1', title: 'Undo' } } },
        { id: 'wamid.list', from: SENDER_PHONE, type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: 'cat:food', title: 'Food' } } },
        { id: 'wamid.template', from: SENDER_PHONE, type: 'button', button: { payload: 'cancel', text: 'Cancel' } },
        { id: 'wamid.audio', from: SENDER_PHONE, type: 'audio', audio: { id: 'media-audio', mime_type: 'audio/ogg; codecs=opus' } },
        { id: 'wamid.image', from: SENDER_PHONE, type: 'image', image: { id: 'media-image', caption: 'lunch receipt' } },
        { id: 'wamid.image-no-caption', from: SENDER_PHONE, type: 'image', image: { id: 'media-image-2' } },
        { id: 'wamid.sticker', from: SENDER_PHONE, type: 'sticker', sticker: { id: 'media-sticker' } },
        { id: 'wamid.empty-interactive', from: SENDER_PHONE, type: 'interactive', interactive: { type: 'nfm_reply' } },
      ];
      const rawBody = JSON.stringify(webhookPayload(inbound));

      const response = await postWebhook(testApp, rawBody, sign(rawBody)).expect(200);
      expect(testApp.handledMessages).not.toHaveBeenCalled();
      await testApp.backgroundRunner.runPending();

      expect(response.body).toEqual({ received: 9 });
      expect(testApp.handledMessages.mock.calls).toEqual([
        [{ id: 'wamid.text', phone: SENDER_PHONE, kind: 'text', text: 'lunch 25' }],
        [{ id: 'wamid.button', phone: SENDER_PHONE, kind: 'choice', choiceId: 'undo:tx-1' }],
        [{ id: 'wamid.list', phone: SENDER_PHONE, kind: 'choice', choiceId: 'cat:food' }],
        [{ id: 'wamid.template', phone: SENDER_PHONE, kind: 'choice', choiceId: 'cancel' }],
        [{ id: 'wamid.audio', phone: SENDER_PHONE, kind: 'audio', mediaId: 'media-audio' }],
        [{ id: 'wamid.image', phone: SENDER_PHONE, kind: 'image', mediaId: 'media-image', caption: 'lunch receipt' }],
        [{ id: 'wamid.image-no-caption', phone: SENDER_PHONE, kind: 'image', mediaId: 'media-image-2', caption: null }],
        [{ id: 'wamid.sticker', phone: SENDER_PHONE, kind: 'unsupported' }],
        [{ id: 'wamid.empty-interactive', phone: SENDER_PHONE, kind: 'unsupported' }],
      ]);
    });

    it('keeps handling the remaining messages when one of them fails', async () => {
      testApp = await buildWebhookTestApp(CONFIGURED_WHATSAPP);
      testApp.handledMessages.mockRejectedValueOnce(new Error('ledger unavailable'));
      const rawBody = JSON.stringify(webhookPayload([textMessage('wamid.1', 'lunch 25'), textMessage('wamid.2', 'taxi 10')]));

      await postWebhook(testApp, rawBody, sign(rawBody)).expect(200);
      await testApp.backgroundRunner.runPending();

      expect(testApp.handledMessages).toHaveBeenCalledTimes(2);
    });
  });
});
