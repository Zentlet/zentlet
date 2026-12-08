import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { User } from '../../../../modules/user/domain/user';
import { buildHttpTestApp, type HttpTestApp } from '../../../testing/http-test-app';
import { CronSecretGuard } from '../cron-secret.guard';
import { UnprocessableEntitySchemaPipe } from '../unprocessable-entity-schema.pipe';

const CRON_SECRET = 'cron-secret-for-tests';
const noteSchema = z.object({ title: z.string().min(1), amount: z.number() });

@Controller('api/probe')
class ProbeController {
  @Get('me')
  me(@CurrentUser() user: User) {
    return { id: user.id };
  }

  @Post('notes')
  create(@Body(new UnprocessableEntitySchemaPipe(noteSchema, 'Invalid body')) body: z.infer<typeof noteSchema>) {
    return body;
  }

  @Public()
  @UseGuards(CronSecretGuard)
  @Get('cron')
  cron() {
    return { ran: true };
  }
}

describe('shared HTTP building blocks', () => {
  let testApp: HttpTestApp;

  beforeEach(async () => {
    testApp = await buildHttpTestApp({
      controllers: [ProbeController],
      providers: [CronSecretGuard, { provide: ConfigService, useValue: new ConfigService({ CRON_SECRET }) }],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  it('rejects a request without a session with 401', async () => {
    await request(testApp.app.getHttpServer()).get('/api/probe/me').expect(401);
  });

  it('resolves the signed-in user for a session-protected route', async () => {
    const agent = await testApp.signedInAs('user-1');

    const response = await agent.get('/api/probe/me').expect(200);

    expect(response.body).toEqual({ id: 'user-1' });
  });

  it('answers an invalid body with 422 and the first issue as "path: message", like apps/web', async () => {
    const agent = await testApp.signedInAs('user-1');

    const response = await agent.post('/api/probe/notes').send({ title: '', amount: 3 }).expect(422);

    expect(response.body).toEqual({ message: expect.stringMatching(/^title: /) });
  });

  it('passes a valid body through as the parsed value', async () => {
    const agent = await testApp.signedInAs('user-1');

    const response = await agent.post('/api/probe/notes').send({ title: 'Lunch', amount: 3 }).expect(201);

    expect(response.body).toEqual({ title: 'Lunch', amount: 3 });
  });

  it('lets a cron call through only with the exact bearer secret', async () => {
    const server = testApp.app.getHttpServer();

    await request(server).get('/api/probe/cron').expect(401);
    await request(server).get('/api/probe/cron').set('Authorization', 'Bearer wrong').expect(401);
    const response = await request(server).get('/api/probe/cron').set('Authorization', `Bearer ${CRON_SECRET}`).expect(200);

    expect(response.body).toEqual({ ran: true });
  });
});
