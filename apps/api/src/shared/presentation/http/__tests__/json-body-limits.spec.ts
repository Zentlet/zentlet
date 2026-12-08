import { Body, Controller, HttpCode, Post, type RawBodyRequest, Req } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { registerJsonBodyParsers } from '../json-body-limits';

type ReceivedBody = { padding: string };

@Controller('api')
class BodyProbeController {
  @Post(['inbox/email/postmark', 'whatsapp/webhook', 'budget'])
  @HttpCode(200)
  receive(@Req() incoming: RawBodyRequest<Request>, @Body() body: ReceivedBody) {
    return { rawBytes: incoming.rawBody?.length ?? 0, paddingLength: body.padding.length };
  }
}

function jsonOfSize(bytes: number): string {
  const envelope = JSON.stringify({ padding: '' });
  return JSON.stringify({ padding: 'x'.repeat(bytes - envelope.length) });
}

describe('registerJsonBodyParsers', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [BodyProbeController] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true });
    registerJsonBodyParsers(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const post = (path: string, body: string) =>
    request(app.getHttpServer()).post(path).set('Content-Type', 'application/json').send(body);

  it('accepts an inbound email up to 4 MB, like apps/web, and keeps the raw bytes', async () => {
    const body = jsonOfSize(3 * 1024 * 1024);

    const response = await post('/api/inbox/email/postmark', body).expect(200);

    expect(response.body.rawBytes).toBe(Buffer.byteLength(body));
  });

  it('rejects an inbound email over 4 MB with 413', async () => {
    await post('/api/inbox/email/postmark', jsonOfSize(5 * 1024 * 1024)).expect(413);
  });

  it('accepts a WhatsApp webhook up to 1 MB and rejects one over it', async () => {
    await post('/api/whatsapp/webhook', jsonOfSize(900 * 1024)).expect(200);
    await post('/api/whatsapp/webhook', jsonOfSize(2 * 1024 * 1024)).expect(413);
  });

  it('keeps the 100 KB default on every other route, with the raw bytes still captured', async () => {
    const small = jsonOfSize(1024);

    const response = await post('/api/budget', small).expect(200);

    expect(response.body.rawBytes).toBe(Buffer.byteLength(small));
    await post('/api/budget', jsonOfSize(200 * 1024)).expect(413);
  });
});
