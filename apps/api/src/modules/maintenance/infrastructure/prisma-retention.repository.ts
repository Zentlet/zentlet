import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { RetentionRepository } from '../domain/retention.repository';

const countOf = async (deletion: Promise<{ count: number }>) => (await deletion).count;

@Injectable()
export class PrismaRetentionRepository extends RetentionRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  deleteUsageLimitsBefore(cutoff: Date): Promise<number> {
    return countOf(this.prisma.usageLimit.deleteMany({ where: { windowStart: { lt: cutoff } } }));
  }

  deleteAuthRateLimitsBefore(cutoff: Date): Promise<number> {
    return countOf(this.prisma.rateLimit.deleteMany({ where: { lastRequest: { lt: BigInt(cutoff.getTime()) } } }));
  }

  deleteVerificationsExpiredBy(now: Date): Promise<number> {
    return countOf(this.prisma.verification.deleteMany({ where: { expiresAt: { lt: now } } }));
  }

  deleteNotificationsBefore(cutoff: Date): Promise<number> {
    return countOf(this.prisma.notification.deleteMany({ where: { createdAt: { lt: cutoff } } }));
  }

  deleteInboxItemsResolvedBefore(cutoff: Date): Promise<number> {
    return countOf(
      this.prisma.inboxTransaction.deleteMany({ where: { status: { not: 'pending' }, resolvedAt: { lt: cutoff } } }),
    );
  }

  deleteWhatsappMessagesBefore(cutoff: Date): Promise<number> {
    return countOf(this.prisma.whatsappMessage.deleteMany({ where: { receivedAt: { lt: cutoff } } }));
  }

  deleteWhatsappLinkCodesExpiredBy(now: Date): Promise<number> {
    return countOf(this.prisma.whatsappLinkCode.deleteMany({ where: { expiresAt: { lt: now } } }));
  }

  countUsersWithoutConsentCreatedBefore(cutoff: Date): Promise<number> {
    return this.prisma.user.count({ where: { consents: { none: {} }, createdAt: { lt: cutoff } } });
  }
}
