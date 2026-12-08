import { describe, expect, it, vi } from 'vitest';

import type { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PrismaRetentionRepository } from './prisma-retention.repository';

const CUTOFF = new Date('2026-09-28T09:00:00.000Z');

function deleteManyReturning(count: number) {
  return vi.fn(async () => ({ count }));
}

function setup() {
  const prisma = {
    usageLimit: { deleteMany: deleteManyReturning(1) },
    rateLimit: { deleteMany: deleteManyReturning(2) },
    verification: { deleteMany: deleteManyReturning(3) },
    notification: { deleteMany: deleteManyReturning(4) },
    inboxTransaction: { deleteMany: deleteManyReturning(5) },
    whatsappMessage: { deleteMany: deleteManyReturning(6) },
    whatsappLinkCode: { deleteMany: deleteManyReturning(7) },
    user: { count: vi.fn(async () => 8) },
  };
  return { prisma, retentionRepository: new PrismaRetentionRepository(prisma as unknown as PrismaService) };
}

describe('PrismaRetentionRepository', () => {
  it('deletes usage limits whose window started strictly before the cutoff', async () => {
    const { prisma, retentionRepository } = setup();

    await expect(retentionRepository.deleteUsageLimitsBefore(CUTOFF)).resolves.toBe(1);
    expect(prisma.usageLimit.deleteMany).toHaveBeenCalledWith({ where: { windowStart: { lt: CUTOFF } } });
  });

  it('deletes auth rate limits whose last request, in epoch milliseconds, is strictly before the cutoff', async () => {
    const { prisma, retentionRepository } = setup();

    await expect(retentionRepository.deleteAuthRateLimitsBefore(CUTOFF)).resolves.toBe(2);
    expect(prisma.rateLimit.deleteMany).toHaveBeenCalledWith({
      where: { lastRequest: { lt: BigInt(CUTOFF.getTime()) } },
    });
  });

  it('deletes verifications that expired strictly before the given moment', async () => {
    const { prisma, retentionRepository } = setup();

    await expect(retentionRepository.deleteVerificationsExpiredBy(CUTOFF)).resolves.toBe(3);
    expect(prisma.verification.deleteMany).toHaveBeenCalledWith({ where: { expiresAt: { lt: CUTOFF } } });
  });

  it('deletes notifications created strictly before the cutoff', async () => {
    const { prisma, retentionRepository } = setup();

    await expect(retentionRepository.deleteNotificationsBefore(CUTOFF)).resolves.toBe(4);
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({ where: { createdAt: { lt: CUTOFF } } });
  });

  it('deletes only non-pending inbox items resolved strictly before the cutoff', async () => {
    const { prisma, retentionRepository } = setup();

    await expect(retentionRepository.deleteInboxItemsResolvedBefore(CUTOFF)).resolves.toBe(5);
    expect(prisma.inboxTransaction.deleteMany).toHaveBeenCalledWith({
      where: { status: { not: 'pending' }, resolvedAt: { lt: CUTOFF } },
    });
  });

  it('deletes whatsapp messages received strictly before the cutoff', async () => {
    const { prisma, retentionRepository } = setup();

    await expect(retentionRepository.deleteWhatsappMessagesBefore(CUTOFF)).resolves.toBe(6);
    expect(prisma.whatsappMessage.deleteMany).toHaveBeenCalledWith({ where: { receivedAt: { lt: CUTOFF } } });
  });

  it('deletes whatsapp link codes that expired strictly before the given moment', async () => {
    const { prisma, retentionRepository } = setup();

    await expect(retentionRepository.deleteWhatsappLinkCodesExpiredBy(CUTOFF)).resolves.toBe(7);
    expect(prisma.whatsappLinkCode.deleteMany).toHaveBeenCalledWith({ where: { expiresAt: { lt: CUTOFF } } });
  });

  it('counts users without any consent created strictly before the cutoff', async () => {
    const { prisma, retentionRepository } = setup();

    await expect(retentionRepository.countUsersWithoutConsentCreatedBefore(CUTOFF)).resolves.toBe(8);
    expect(prisma.user.count).toHaveBeenCalledWith({ where: { consents: { none: {} }, createdAt: { lt: CUTOFF } } });
  });
});
