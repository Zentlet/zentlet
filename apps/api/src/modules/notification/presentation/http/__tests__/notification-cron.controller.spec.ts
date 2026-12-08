import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { CronSecretGuard } from '../../../../../shared/presentation/http/cron-secret.guard';
import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { DispatchPendingDeliveriesUseCase } from '../../../application/use-cases/dispatch-pending-deliveries/dispatch-pending-deliveries.use-case';
import { NotificationChannelRegistry } from '../../../domain/notification-channel/notification-channel-registry';
import { NotificationDeliveryRepository } from '../../../domain/notification-delivery/notification-delivery.repository';
import { FakeNotificationChannel } from '../../../infrastructure/notification-channel/fake-notification-channel';
import { FakeNotificationChannelRegistry } from '../../../infrastructure/notification-channel/fake-notification-channel-registry';
import { InMemoryNotificationDeliveryRepository } from '../../../infrastructure/notification-delivery/in-memory-notification-delivery.repository';
import { NotificationCronController } from '../notification-cron.controller';

const CRON_SECRET = 'cron-secret-for-tests';

describe('NotificationCronController', () => {
  let testApp: HttpTestApp;
  let deliveries: InMemoryNotificationDeliveryRepository;
  let emailChannel: FakeNotificationChannel;

  beforeEach(async () => {
    deliveries = new InMemoryNotificationDeliveryRepository();
    emailChannel = new FakeNotificationChannel('email');
    const channelRegistry = new FakeNotificationChannelRegistry();
    channelRegistry.register(emailChannel);
    testApp = await buildHttpTestApp({
      controllers: [NotificationCronController],
      providers: [
        DispatchPendingDeliveriesUseCase,
        CronSecretGuard,
        { provide: ConfigService, useValue: new ConfigService({ CRON_SECRET }) },
        { provide: NotificationDeliveryRepository, useValue: deliveries },
        { provide: NotificationChannelRegistry, useValue: channelRegistry },
        { provide: Logger, useClass: FakeLogger },
      ],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  it('rejects a call without a bearer secret with 401', async () => {
    const response = await request(testApp.app.getHttpServer()).get('/api/cron/notifications').expect(401);

    expect(response.body).toEqual({ message: 'Unauthorized' });
  });

  it('rejects a call with a wrong bearer secret with 401 and dispatches nothing', async () => {
    deliveries.registerNotification({
      id: 'notification-1',
      userId: 'user-1',
      type: 'list.owned',
      data: {},
      dedupeKey: null,
      readAt: null,
      createdAt: new Date(),
    });
    await deliveries.createPending('notification-1', ['email']);

    await request(testApp.app.getHttpServer())
      .get('/api/cron/notifications')
      .set('Authorization', 'Bearer wrong')
      .expect(401);

    expect(emailChannel.send).not.toHaveBeenCalled();
  });

  it('dispatches due deliveries with the right bearer secret and answers 200 with the result', async () => {
    deliveries.registerNotification({
      id: 'notification-1',
      userId: 'user-1',
      type: 'list.owned',
      data: {},
      dedupeKey: null,
      readAt: null,
      createdAt: new Date(),
    });
    await deliveries.createPending('notification-1', ['email']);

    const response = await request(testApp.app.getHttpServer())
      .get('/api/cron/notifications')
      .set('Authorization', `Bearer ${CRON_SECRET}`)
      .expect(200);

    expect(response.body).toEqual({ processed: 1, sent: 1, retried: 0, failed: 0 });
    expect(emailChannel.send).toHaveBeenCalledOnce();
  });
});
