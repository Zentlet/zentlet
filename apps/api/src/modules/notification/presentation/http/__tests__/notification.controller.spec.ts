import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { ListNotificationsUseCase } from '../../../application/use-cases/list-notifications/list-notifications.use-case';
import { MarkNotificationReadUseCase } from '../../../application/use-cases/mark-notification-read/mark-notification-read.use-case';
import { NotificationRepository } from '../../../domain/notification/notification.repository';
import { InMemoryNotificationRepository } from '../../../infrastructure/notification/in-memory-notification.repository';
import { NotificationController } from '../notification.controller';

describe('NotificationController', () => {
  let testApp: HttpTestApp;
  let notifications: InMemoryNotificationRepository;

  beforeEach(async () => {
    notifications = new InMemoryNotificationRepository();
    testApp = await buildHttpTestApp({
      controllers: [NotificationController],
      providers: [
        ListNotificationsUseCase,
        MarkNotificationReadUseCase,
        { provide: NotificationRepository, useValue: notifications },
      ],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('GET /api/notification', () => {
    it('rejects a request without a session with 401', async () => {
      const response = await request(testApp.app.getHttpServer()).get('/api/notification').expect(401);

      expect(response.body).toMatchObject({ message: 'Unauthorized' });
    });

    it("answers 200 with only the signed-in user's feed, serialized like apps/web", async () => {
      const ownNotification = await notifications.create({
        userId: 'user-1',
        type: 'list.owned',
        data: { listId: 'list-1', listName: 'Home' },
        dedupeKey: 'list.owned:list-1',
      });
      await notifications.create({
        userId: 'user-2',
        type: 'list.owned',
        data: { listId: 'list-2', listName: 'Trip' },
        dedupeKey: 'list.owned:list-2',
      });
      if (ownNotification === 'duplicate') {
        throw new Error('seed notification unexpectedly deduplicated');
      }
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.get('/api/notification').expect(200);

      expect(response.body).toEqual({
        items: [
          {
            id: ownNotification.id,
            type: 'list.owned',
            data: { listId: 'list-1', listName: 'Home' },
            readAt: null,
            createdAt: ownNotification.createdAt.toISOString(),
          },
        ],
        unreadCount: 1,
      });
    });

    it('serializes readAt as an ISO string once the notification is read', async () => {
      await notifications.create({ userId: 'user-1', type: 'list.owned', data: {}, dedupeKey: 'a' });
      const readAt = new Date('2026-12-01T10:00:00.000Z');
      await notifications.markAllRead('user-1', readAt);
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.get('/api/notification').expect(200);

      expect(response.body.items[0].readAt).toBe(readAt.toISOString());
      expect(response.body.unreadCount).toBe(0);
    });
  });

  describe('POST /api/notification/read', () => {
    it('rejects a request without a session with 401', async () => {
      const response = await request(testApp.app.getHttpServer()).post('/api/notification/read').expect(401);

      expect(response.body).toMatchObject({ message: 'Unauthorized' });
    });

    it("answers 204 with no body and marks only the signed-in user's notifications as read", async () => {
      await notifications.create({ userId: 'user-1', type: 'list.owned', data: {}, dedupeKey: 'a' });
      await notifications.create({ userId: 'user-1', type: 'list.owned', data: {}, dedupeKey: 'b' });
      await notifications.create({ userId: 'user-2', type: 'list.owned', data: {}, dedupeKey: 'c' });
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/notification/read').expect(204);

      expect(response.text).toBe('');
      expect(await notifications.countUnread('user-1')).toBe(0);
      expect(await notifications.countUnread('user-2')).toBe(1);
    });
  });
});
