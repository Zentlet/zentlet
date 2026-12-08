import { describe, expect, it } from 'vitest';

import { InMemoryNotificationRepository } from '../../../infrastructure/notification/in-memory-notification.repository';
import { FindDedupeKeysUseCase } from './find-dedupe-keys.use-case';

async function setup() {
  const notifications = new InMemoryNotificationRepository();
  const notice = { type: 'budget.alert', data: {} };
  await notifications.create({ ...notice, userId: 'user-1', dedupeKey: 'budget:b1:2026-09-01:alert:a80' });
  await notifications.create({ ...notice, userId: 'user-1', dedupeKey: 'budget:b1:2026-09-01:exceeded' });
  await notifications.create({ ...notice, userId: 'user-1', dedupeKey: 'budget:b1:2026-08-01:exceeded' });
  await notifications.create({ ...notice, userId: 'user-1', dedupeKey: null });
  await notifications.create({ ...notice, userId: 'user-2', dedupeKey: 'budget:b1:2026-09-01:exceeded' });
  return new FindDedupeKeysUseCase(notifications);
}

describe('FindDedupeKeysUseCase', () => {
  it("answers the user's dedupe keys that start with the prefix", async () => {
    const useCase = await setup();

    const keys = await useCase.execute({ userId: 'user-1', prefix: 'budget:b1:2026-09-01:' });

    expect(keys.sort()).toEqual(['budget:b1:2026-09-01:alert:a80', 'budget:b1:2026-09-01:exceeded']);
  });

  it('answers nothing when no key starts with the prefix', async () => {
    const useCase = await setup();

    expect(await useCase.execute({ userId: 'user-1', prefix: 'budget:b2:' })).toEqual([]);
  });
});
