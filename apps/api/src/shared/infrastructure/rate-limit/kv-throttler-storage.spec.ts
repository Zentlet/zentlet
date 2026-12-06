import { describe, expect, it, vi } from 'vitest';
import type { KvService } from '../kv/kv.service';
import { KvThrottlerStorage } from './kv-throttler-storage';

function build(kvCount: number | null) {
  const increment = vi.fn(async () => kvCount ?? 0);
  const kv = {
    withStore: async (
      operation: (store: { increment: typeof increment }) => Promise<number>,
    ) => (kvCount === null ? null : operation({ increment })),
  } as unknown as KvService;
  return { storage: new KvThrottlerStorage(kv), increment };
}

describe('KvThrottlerStorage', () => {
  it('allows the request while the count stays within the limit', async () => {
    const { storage } = build(3);
    expect(
      await storage.increment('1.2.3.4', 60000, 3, 60000, 'default'),
    ).toEqual({ totalHits: 3, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 });
  });

  it('blocks once the count exceeds the limit', async () => {
    const { storage } = build(4);
    expect(
      await storage.increment('1.2.3.4', 60000, 3, 60000, 'default'),
    ).toEqual({ totalHits: 4, timeToExpire: 60, isBlocked: true, timeToBlockExpire: 60 });
  });

  it('namespaces the key by throttler name and tracker', async () => {
    const { storage, increment } = build(1);
    await storage.increment('1.2.3.4', 60000, 3, 60000, 'default');
    expect(increment).toHaveBeenCalledWith('throttle:default:1.2.3.4', 60000);
  });

  it('lets the request through when the key-value store is unavailable', async () => {
    const { storage } = build(null);
    expect(
      await storage.increment('1.2.3.4', 60000, 3, 60000, 'default'),
    ).toEqual({ totalHits: 0, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 });
  });
});
