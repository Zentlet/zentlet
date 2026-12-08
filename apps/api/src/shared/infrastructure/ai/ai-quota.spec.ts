import { describe, expect, it, vi } from 'vitest';

import type { Logger } from '../logger/logger';
import type { RateLimitService } from '../rate-limit/rate-limit.service';
import { AiQuota } from './ai-quota';

function buildQuota(hitResult: { allowed: boolean; count: number }) {
  const hit = vi.fn(async () => hitResult);
  const warn = vi.fn();
  const logger: Logger = { debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() };
  const quota = new AiQuota({ hit } as unknown as RateLimitService, logger);
  return { quota, hit, warn };
}

describe('AiQuota', () => {
  it('counts every AI call against the user key shared by all AI operations, 30 per minute', async () => {
    const { quota, hit } = buildQuota({ allowed: true, count: 1 });

    expect(await quota.allowCall('user-1', 'whatsapp.interpret_message')).toBe(true);
    expect(hit).toHaveBeenCalledWith('ai:user-1', 30, 60_000);
  });

  it('refuses the call once the user exhausted the window and warns only on the first refusal', async () => {
    const firstRefusal = buildQuota({ allowed: false, count: 31 });
    const laterRefusal = buildQuota({ allowed: false, count: 32 });

    expect(await firstRefusal.quota.allowCall('user-1', 'transaction.scan_receipt')).toBe(false);
    expect(await laterRefusal.quota.allowCall('user-1', 'transaction.scan_receipt')).toBe(false);
    expect(firstRefusal.warn).toHaveBeenCalledWith(
      { userId: 'user-1', operation: 'transaction.scan_receipt' },
      'ai.rate_limited',
    );
    expect(laterRefusal.warn).not.toHaveBeenCalled();
  });
});
