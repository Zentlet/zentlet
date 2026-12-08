import { describe, expect, it } from 'vitest';

import { FakeLogger } from '../../../../shared/infrastructure/logger/fake-logger';
import { DispatchPendingDeliveriesUseCase } from '../../../notification/application/use-cases/dispatch-pending-deliveries/dispatch-pending-deliveries.use-case';
import { FindDedupeKeysUseCase } from '../../../notification/application/use-cases/find-dedupe-keys/find-dedupe-keys.use-case';
import { NotifyUseCase } from '../../../notification/application/use-cases/notify/notify.use-case';
import { FakeNotificationChannel } from '../../../notification/infrastructure/notification-channel/fake-notification-channel';
import { FakeNotificationChannelRegistry } from '../../../notification/infrastructure/notification-channel/fake-notification-channel-registry';
import { InMemoryNotificationChannelFlags } from '../../../notification/infrastructure/notification-channel/in-memory-notification-channel-flags';
import { InMemoryNotificationDeliveryRepository } from '../../../notification/infrastructure/notification-delivery/in-memory-notification-delivery.repository';
import { InMemoryNotificationRepository } from '../../../notification/infrastructure/notification/in-memory-notification.repository';
import type { BudgetNotice } from '../../domain/budget-notifier';
import { NotificationBudgetNotifier } from '../notification-budget-notifier';

const notice: BudgetNotice = {
  type: 'budget.alert',
  userId: 'user-1',
  dedupeKey: 'budget:b1:2026-09-01:alert:a80',
  data: { budgetId: 'b1', categoryName: 'Comida', currency: 'PEN', spent: 850, limit: 1000, periodFrom: '2026-09-01' },
};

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
  const notifier = new NotificationBudgetNotifier(notify, new FindDedupeKeysUseCase(notifications));
  return { notifier, notifications, channelFlags, emailChannel };
}

describe('NotificationBudgetNotifier', () => {
  it('stores the budget notice as a notification row of the same type, data and dedupe key', async () => {
    const { notifier, notifications } = setup();

    await notifier.notify(notice);

    expect(await notifications.findLatest('user-1', 10)).toMatchObject([
      { userId: 'user-1', type: 'budget.alert', dedupeKey: notice.dedupeKey, data: notice.data, readAt: null },
    ]);
  });

  it('stores the notice only once and reports its key as already sent', async () => {
    const { notifier, notifications } = setup();

    await notifier.notify(notice);
    await notifier.notify(notice);

    expect(await notifications.findLatest('user-1', 10)).toHaveLength(1);
    expect(await notifier.sentKeys('user-1', 'budget:b1:2026-09-01:')).toEqual([notice.dedupeKey]);
  });

  it('emails the notice when the user has the email channel on', async () => {
    const { notifier, channelFlags, emailChannel } = setup();
    channelFlags.enable('user-1', 'email');

    await notifier.notify(notice);

    expect(emailChannel.send).toHaveBeenCalledTimes(1);
  });
});
