import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeLogger } from '../../../../shared/infrastructure/logger/fake-logger';
import { DispatchPendingDeliveriesUseCase } from '../../../notification/application/use-cases/dispatch-pending-deliveries/dispatch-pending-deliveries.use-case';
import { NotifyUseCase } from '../../../notification/application/use-cases/notify/notify.use-case';
import { FakeNotificationChannel } from '../../../notification/infrastructure/notification-channel/fake-notification-channel';
import { FakeNotificationChannelRegistry } from '../../../notification/infrastructure/notification-channel/fake-notification-channel-registry';
import { InMemoryNotificationChannelFlags } from '../../../notification/infrastructure/notification-channel/in-memory-notification-channel-flags';
import { InMemoryNotificationDeliveryRepository } from '../../../notification/infrastructure/notification-delivery/in-memory-notification-delivery.repository';
import { InMemoryNotificationRepository } from '../../../notification/infrastructure/notification/in-memory-notification.repository';
import { NotificationTransactionListNotifier } from './notification-transaction-list-notifier';

const NOW = new Date('2026-12-07T15:00:00.000Z');

function setup() {
  const notifications = new InMemoryNotificationRepository();
  const deliveries = new InMemoryNotificationDeliveryRepository(notifications);
  const channelFlags = new InMemoryNotificationChannelFlags();
  const emailChannel = new FakeNotificationChannel('email');
  const registry = new FakeNotificationChannelRegistry();
  registry.register(emailChannel);
  const logger = new FakeLogger();
  const notify = new NotifyUseCase(
    notifications,
    deliveries,
    channelFlags,
    new DispatchPendingDeliveriesUseCase(deliveries, registry, logger),
    logger,
  );
  return { notifier: new NotificationTransactionListNotifier(notify), notifications, channelFlags, emailChannel };
}

describe('NotificationTransactionListNotifier', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('stores a list.joined notification for the owner with the list and member names', async () => {
    const { notifier, notifications } = setup();

    await notifier.memberJoined('owner-1', { listId: 'list-1', listName: 'Casa', memberName: 'Julia' });

    expect(await notifications.findLatest('owner-1', 10)).toMatchObject([
      {
        userId: 'owner-1',
        type: 'list.joined',
        data: { listId: 'list-1', listName: 'Casa', memberName: 'Julia' },
        dedupeKey: `list.joined:list-1:${NOW.getTime()}`,
        readAt: null,
      },
    ]);
  });

  it('sends it through no channel, even when the owner has email on', async () => {
    const { notifier, channelFlags, emailChannel } = setup();
    channelFlags.enable('owner-1', 'email');

    await notifier.memberJoined('owner-1', { listId: 'list-1', listName: 'Casa', memberName: 'Julia' });

    expect(emailChannel.send).not.toHaveBeenCalled();
  });

  it('stores one notification per join, even for the same list', async () => {
    const { notifier, notifications } = setup();

    await notifier.memberJoined('owner-1', { listId: 'list-1', listName: 'Casa', memberName: 'Julia' });
    vi.setSystemTime(new Date(NOW.getTime() + 1));
    await notifier.memberJoined('owner-1', { listId: 'list-1', listName: 'Casa', memberName: 'Mario' });

    expect(await notifications.findLatest('owner-1', 10)).toHaveLength(2);
  });
});
