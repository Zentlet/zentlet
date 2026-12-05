import { describe, expect, it, vi } from 'vitest';
import type { KvService } from '../kv/kv.service';
import type { Logger } from '../logger/logger';
import type { PrismaService } from '../prisma/prisma.service';
import { RateLimitService } from './rate-limit.service';

function build(options: {
  kvCount?: number | null;
  databaseCount?: number | Error;
}) {
  const increment = vi.fn(async () => options.kvCount ?? 0);
  const kv = {
    withStore: async (
      operation: (store: { increment: typeof increment }) => Promise<number>,
    ) => (options.kvCount === null ? null : operation({ increment })),
  } as unknown as KvService;
  const queryRaw = vi.fn(async () => {
    if (options.databaseCount instanceof Error) throw options.databaseCount;
    return [{ count: options.databaseCount ?? 1 }];
  });
  const executeRaw = vi.fn(async () => 0);
  const prisma = {
    $queryRaw: queryRaw,
    $executeRaw: executeRaw,
  } as unknown as PrismaService;
  const logError = vi.fn();
  const logger = { error: logError } as unknown as Logger;
  return {
    service: new RateLimitService(kv, prisma, logger),
    increment,
    queryRaw,
    executeRaw,
    logError,
  };
}

describe('RateLimitService', () => {
  it('allows uses up to the limit and blocks the next one, counting in the key-value store', async () => {
    expect(
      (await build({ kvCount: 3 }).service.hit('a', 3, 1000)).allowed,
    ).toBe(true);
    expect(
      (await build({ kvCount: 4 }).service.hit('a', 3, 1000)).allowed,
    ).toBe(false);
  });

  it('namespaces the key and passes the window to the store', async () => {
    const { service, increment } = build({ kvCount: 1 });
    await service.hit('sign-in:1.2.3.4', 3, 5000);
    expect(increment).toHaveBeenCalledWith('rate:sign-in:1.2.3.4', 5000);
  });

  it('counts in the database when the store is unavailable', async () => {
    const { service, queryRaw } = build({ kvCount: null, databaseCount: 5 });
    expect(await service.hit('a', 3, 1000)).toEqual({
      allowed: false,
      count: 5,
    });
    expect(queryRaw).toHaveBeenCalledOnce();
  });

  it('lets the request through and logs when neither backend answers', async () => {
    const { service, logError } = build({
      kvCount: null,
      databaseCount: new Error('down'),
    });
    expect(await service.hit('auth:x', 3, 1000)).toEqual({
      allowed: true,
      count: 0,
    });
    expect(logError).toHaveBeenCalled();
  });

  it('sweeps day-old rows now and then, only when counting in the database', async () => {
    const random = vi.spyOn(Math, 'random');
    const { service, executeRaw } = build({ kvCount: null, databaseCount: 1 });

    random.mockReturnValue(0.5);
    await service.hit('a', 3, 1000);
    expect(executeRaw).not.toHaveBeenCalled();

    random.mockReturnValue(0.001);
    await service.hit('a', 3, 1000);
    expect(executeRaw).toHaveBeenCalledOnce();

    random.mockRestore();
  });

  it('still counts when the sweep fails', async () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.001);
    const { service, executeRaw } = build({ kvCount: null, databaseCount: 2 });
    executeRaw.mockRejectedValue(new Error('locked'));

    expect(await service.hit('a', 3, 1000)).toEqual({
      allowed: true,
      count: 2,
    });

    random.mockRestore();
  });
});
