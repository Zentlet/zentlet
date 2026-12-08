import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import { InMemoryRetentionRepository } from '../../../infrastructure/in-memory-retention.repository';
import { RunCleanupUseCase } from './run-cleanup.use-case';

const NOW = new Date('2026-09-29T09:00:00.000Z');
const ONE_DAY_AGO = new Date('2026-09-28T09:00:00.000Z');
const NINETY_DAYS_AGO = new Date('2026-07-01T09:00:00.000Z');
const THIRTY_DAYS_AGO = new Date('2026-08-30T09:00:00.000Z');
const SEVEN_DAYS_AGO = new Date('2026-09-22T09:00:00.000Z');

const justBefore = (date: Date) => new Date(date.getTime() - 1);

beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

function setup() {
  const retentionRepository = new InMemoryRetentionRepository();
  const logger = new FakeLogger();
  const info = vi.spyOn(logger, 'info');
  const warn = vi.spyOn(logger, 'warn');
  return { retentionRepository, info, warn, useCase: new RunCleanupUseCase(retentionRepository, logger) };
}

describe('RunCleanupUseCase', () => {
  it('deletes usage limits whose window started more than one day ago and keeps the rest', async () => {
    const { useCase, retentionRepository } = setup();
    retentionRepository.usageLimits = [{ windowStart: justBefore(ONE_DAY_AGO) }, { windowStart: ONE_DAY_AGO }];

    const result = await useCase.execute();

    expect(result.deleted.usageLimits).toBe(1);
    expect(retentionRepository.usageLimits).toEqual([{ windowStart: ONE_DAY_AGO }]);
  });

  it('deletes auth rate limits whose last request is more than one day old and keeps the rest', async () => {
    const { useCase, retentionRepository } = setup();
    const lastRequestOneDayAgo = BigInt(ONE_DAY_AGO.getTime());
    retentionRepository.authRateLimits = [
      { lastRequest: lastRequestOneDayAgo - 1n },
      { lastRequest: lastRequestOneDayAgo },
    ];

    const result = await useCase.execute();

    expect(result.deleted.authRateLimits).toBe(1);
    expect(retentionRepository.authRateLimits).toEqual([{ lastRequest: lastRequestOneDayAgo }]);
  });

  it('deletes verifications that already expired and keeps the ones expiring now or later', async () => {
    const { useCase, retentionRepository } = setup();
    retentionRepository.verifications = [{ expiresAt: justBefore(NOW) }, { expiresAt: NOW }];

    const result = await useCase.execute();

    expect(result.deleted.verifications).toBe(1);
    expect(retentionRepository.verifications).toEqual([{ expiresAt: NOW }]);
  });

  it('deletes notifications older than 90 days and keeps the rest', async () => {
    const { useCase, retentionRepository } = setup();
    retentionRepository.notifications = [{ createdAt: justBefore(NINETY_DAYS_AGO) }, { createdAt: NINETY_DAYS_AGO }];

    const result = await useCase.execute();

    expect(result.deleted.notifications).toBe(1);
    expect(retentionRepository.notifications).toEqual([{ createdAt: NINETY_DAYS_AGO }]);
  });

  it('deletes inbox items resolved more than 30 days ago and keeps pending, unresolved and recent ones', async () => {
    const { useCase, retentionRepository } = setup();
    const pendingWithOldResolvedAt = { status: 'pending', resolvedAt: justBefore(THIRTY_DAYS_AGO) };
    const neverResolved = { status: 'dismissed', resolvedAt: null };
    const resolvedThirtyDaysAgo = { status: 'accepted', resolvedAt: THIRTY_DAYS_AGO };
    retentionRepository.inboxItems = [
      { status: 'accepted', resolvedAt: justBefore(THIRTY_DAYS_AGO) },
      { status: 'dismissed', resolvedAt: justBefore(THIRTY_DAYS_AGO) },
      pendingWithOldResolvedAt,
      neverResolved,
      resolvedThirtyDaysAgo,
    ];

    const result = await useCase.execute();

    expect(result.deleted.inboxItems).toBe(2);
    expect(retentionRepository.inboxItems).toEqual([pendingWithOldResolvedAt, neverResolved, resolvedThirtyDaysAgo]);
  });

  it('deletes whatsapp messages received more than 7 days ago and keeps the rest', async () => {
    const { useCase, retentionRepository } = setup();
    retentionRepository.whatsappMessages = [{ receivedAt: justBefore(SEVEN_DAYS_AGO) }, { receivedAt: SEVEN_DAYS_AGO }];

    const result = await useCase.execute();

    expect(result.deleted.whatsappMessages).toBe(1);
    expect(retentionRepository.whatsappMessages).toEqual([{ receivedAt: SEVEN_DAYS_AGO }]);
  });

  it('deletes whatsapp link codes that already expired and keeps the ones expiring now or later', async () => {
    const { useCase, retentionRepository } = setup();
    retentionRepository.whatsappLinkCodes = [{ expiresAt: justBefore(NOW) }, { expiresAt: NOW }];

    const result = await useCase.execute();

    expect(result.deleted.whatsappLinkCodes).toBe(1);
    expect(retentionRepository.whatsappLinkCodes).toEqual([{ expiresAt: NOW }]);
  });

  it('leaves sessions to the auth session store and reports zero deleted sessions', async () => {
    const { useCase } = setup();

    const result = await useCase.execute();

    expect(result.deleted.sessions).toBe(0);
  });

  it('counts users older than one day without any legal consent, without deleting them', async () => {
    const { useCase, retentionRepository } = setup();
    retentionRepository.users = [
      { createdAt: justBefore(ONE_DAY_AGO), consentCount: 0 },
      { createdAt: justBefore(ONE_DAY_AGO), consentCount: 1 },
      { createdAt: ONE_DAY_AGO, consentCount: 0 },
    ];

    const result = await useCase.execute();

    expect(result.usersWithoutConsent).toBe(1);
    expect(retentionRepository.users).toHaveLength(3);
  });

  it('returns and logs every deleted count, without warning when every user has consented', async () => {
    const { useCase, retentionRepository, info, warn } = setup();
    retentionRepository.whatsappLinkCodes = [{ expiresAt: justBefore(NOW) }];

    const result = await useCase.execute();

    const expectedDeleted = {
      usageLimits: 0,
      authRateLimits: 0,
      sessions: 0,
      verifications: 0,
      notifications: 0,
      inboxItems: 0,
      whatsappMessages: 0,
      whatsappLinkCodes: 1,
    };
    expect(result).toEqual({ deleted: expectedDeleted, usersWithoutConsent: 0 });
    expect(info).toHaveBeenCalledWith(expectedDeleted, 'cron.cleanup');
    expect(warn).not.toHaveBeenCalled();
  });

  it('warns when accounts older than one day have no legal consent', async () => {
    const { useCase, retentionRepository, warn } = setup();
    retentionRepository.users = [
      { createdAt: justBefore(ONE_DAY_AGO), consentCount: 0 },
      { createdAt: justBefore(ONE_DAY_AGO), consentCount: 0 },
    ];

    await useCase.execute();

    expect(warn).toHaveBeenCalledWith({ count: 2 }, 'legal.users_without_consent');
  });
});
