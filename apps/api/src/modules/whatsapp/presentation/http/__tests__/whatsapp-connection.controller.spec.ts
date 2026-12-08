import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { GenerateLinkCodeUseCase } from '../../../application/use-cases/generate-link-code/generate-link-code.use-case';
import { GetWhatsappConnectionUseCase } from '../../../application/use-cases/get-whatsapp-connection/get-whatsapp-connection.use-case';
import { UnlinkWhatsappUseCase } from '../../../application/use-cases/unlink-whatsapp/unlink-whatsapp.use-case';
import { WhatsappChannel } from '../../../domain/whatsapp-channel';
import { hashLinkCode } from '../../../domain/whatsapp-link-code/whatsapp-link-code';
import { WhatsappLinkCodeRepository } from '../../../domain/whatsapp-link-code/whatsapp-link-code.repository';
import { WhatsappLinkRepository } from '../../../domain/whatsapp-link/whatsapp-link.repository';
import { ConfiguredWhatsappChannel } from '../../../infrastructure/whatsapp-channel/configured-whatsapp-channel';
import { InMemoryWhatsappLinkCodeRepository } from '../../../infrastructure/whatsapp-link-code/in-memory-whatsapp-link-code.repository';
import { InMemoryWhatsappLinkRepository } from '../../../infrastructure/whatsapp-link/in-memory-whatsapp-link.repository';
import { WhatsappConnectionController } from '../whatsapp-connection.controller';

const CONNECTION_PATH = '/api/whatsapp/connection';
const USER_ID = 'user-1';
const LINKED_PHONE = '51987654321';

const CONFIGURED_WHATSAPP = {
  WHATSAPP_ACCESS_TOKEN: 'access-token-for-tests',
  WHATSAPP_PHONE_NUMBER_ID: '1234567890',
  WHATSAPP_APP_SECRET: 'app-secret-for-tests',
  WHATSAPP_VERIFY_TOKEN: 'verify-token-for-tests',
  WHATSAPP_BUSINESS_PHONE: '+51 999 888 777',
};

const { WHATSAPP_BUSINESS_PHONE: _businessPhone, ...UNCONFIGURED_WHATSAPP } = CONFIGURED_WHATSAPP;

type ConnectionTestApp = HttpTestApp & {
  links: InMemoryWhatsappLinkRepository;
  linkCodes: InMemoryWhatsappLinkCodeRepository;
};

async function buildConnectionTestApp(configValues: Record<string, string>): Promise<ConnectionTestApp> {
  const links = new InMemoryWhatsappLinkRepository();
  const linkCodes = new InMemoryWhatsappLinkCodeRepository();
  const testApp = await buildHttpTestApp({
    controllers: [WhatsappConnectionController],
    providers: [
      GetWhatsappConnectionUseCase,
      GenerateLinkCodeUseCase,
      UnlinkWhatsappUseCase,
      ConfiguredWhatsappChannel,
      { provide: WhatsappChannel, useExisting: ConfiguredWhatsappChannel },
      { provide: ConfigService, useValue: new ConfigService(configValues) },
      { provide: WhatsappLinkRepository, useValue: links },
      { provide: WhatsappLinkCodeRepository, useValue: linkCodes },
    ],
  });
  return { ...testApp, links, linkCodes };
}

describe('WhatsappConnectionController', () => {
  let testApp: ConnectionTestApp;

  afterEach(async () => {
    await testApp.app.close();
  });

  it('answers 401 on every method without a session', async () => {
    testApp = await buildConnectionTestApp(CONFIGURED_WHATSAPP);
    const server = testApp.app.getHttpServer();

    await request(server).get(CONNECTION_PATH).expect(401);
    await request(server).post(CONNECTION_PATH).expect(401);
    await request(server).delete(CONNECTION_PATH).expect(401);
  });

  describe('GET api/whatsapp/connection', () => {
    it('describes an unlinked user', async () => {
      testApp = await buildConnectionTestApp(CONFIGURED_WHATSAPP);
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.get(CONNECTION_PATH).expect(200);

      expect(response.body).toEqual({ isAvailable: true, phone: null, linkedAt: null });
    });

    it('describes a linked user with the phone and the ISO link date', async () => {
      testApp = await buildConnectionTestApp(CONFIGURED_WHATSAPP);
      await testApp.links.linkReplacingPrevious(USER_ID, LINKED_PHONE);
      const linkedAt = (await testApp.links.findByUserId(USER_ID))?.createdAt.toISOString();
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.get(CONNECTION_PATH).expect(200);

      expect(response.body).toEqual({ isAvailable: true, phone: LINKED_PHONE, linkedAt });
    });

    it('reports WhatsApp as unavailable when it is not fully configured', async () => {
      testApp = await buildConnectionTestApp(UNCONFIGURED_WHATSAPP);
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.get(CONNECTION_PATH).expect(200);

      expect(response.body).toEqual({ isAvailable: false, phone: null, linkedAt: null });
    });
  });

  describe('POST api/whatsapp/connection', () => {
    it('creates a link code with its wa.me chat url and stores only its hash for the user', async () => {
      testApp = await buildConnectionTestApp(CONFIGURED_WHATSAPP);
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.post(CONNECTION_PATH).expect(201);

      const body = response.body as { code: string; url: string; expiresAt: string };
      expect(Object.keys(body).sort()).toEqual(['code', 'expiresAt', 'url']);
      expect(body.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      expect(body.url).toBe(`https://wa.me/51999888777?text=${encodeURIComponent(`vincular ${body.code}`)}`);
      expect(new Date(body.expiresAt).toISOString()).toBe(body.expiresAt);
      expect(await testApp.linkCodes.deleteReturningUnexpiredOwner(hashLinkCode(body.code), new Date())).toBe(USER_ID);
    });

    it('answers 404 when WhatsApp is not available', async () => {
      testApp = await buildConnectionTestApp(UNCONFIGURED_WHATSAPP);
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.post(CONNECTION_PATH).expect(404);

      expect(response.body).toEqual({ message: 'WhatsApp is not available' });
    });
  });

  describe('DELETE api/whatsapp/connection', () => {
    it('unlinks the user and answers with the resulting connection', async () => {
      testApp = await buildConnectionTestApp(CONFIGURED_WHATSAPP);
      await testApp.links.linkReplacingPrevious(USER_ID, LINKED_PHONE);
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.delete(CONNECTION_PATH).expect(200);

      expect(response.body).toEqual({ isAvailable: true, phone: null, linkedAt: null });
      expect(await testApp.links.findByUserId(USER_ID)).toBeNull();
    });

    it('answers 404 when the user had no link', async () => {
      testApp = await buildConnectionTestApp(CONFIGURED_WHATSAPP);
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.delete(CONNECTION_PATH).expect(404);

      expect(response.body).toEqual({ message: 'WhatsApp is not linked' });
    });
  });
});
