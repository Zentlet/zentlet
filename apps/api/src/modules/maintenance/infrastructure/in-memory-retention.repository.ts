import { Injectable } from '@nestjs/common';

import { RetentionRepository } from '../domain/retention.repository';

type UsageLimitRow = { windowStart: Date };
type AuthRateLimitRow = { lastRequest: bigint };
type ExpiringRow = { expiresAt: Date };
type NotificationRow = { createdAt: Date };
type InboxItemRow = { status: string; resolvedAt: Date | null };
type WhatsappMessageRow = { receivedAt: Date };
type UserRow = { createdAt: Date; consentCount: number };

function partition<Row>(rows: Row[], isDeleted: (row: Row) => boolean): { kept: Row[]; deletedCount: number } {
  const kept = rows.filter((row) => !isDeleted(row));
  return { kept, deletedCount: rows.length - kept.length };
}

@Injectable()
export class InMemoryRetentionRepository extends RetentionRepository {
  usageLimits: UsageLimitRow[] = [];
  authRateLimits: AuthRateLimitRow[] = [];
  verifications: ExpiringRow[] = [];
  notifications: NotificationRow[] = [];
  inboxItems: InboxItemRow[] = [];
  whatsappMessages: WhatsappMessageRow[] = [];
  whatsappLinkCodes: ExpiringRow[] = [];
  users: UserRow[] = [];

  async deleteUsageLimitsBefore(cutoff: Date): Promise<number> {
    const { kept, deletedCount } = partition(this.usageLimits, (row) => row.windowStart < cutoff);
    this.usageLimits = kept;
    return deletedCount;
  }

  async deleteAuthRateLimitsBefore(cutoff: Date): Promise<number> {
    const cutoffEpochMs = BigInt(cutoff.getTime());
    const { kept, deletedCount } = partition(this.authRateLimits, (row) => row.lastRequest < cutoffEpochMs);
    this.authRateLimits = kept;
    return deletedCount;
  }

  async deleteVerificationsExpiredBy(now: Date): Promise<number> {
    const { kept, deletedCount } = partition(this.verifications, (row) => row.expiresAt < now);
    this.verifications = kept;
    return deletedCount;
  }

  async deleteNotificationsBefore(cutoff: Date): Promise<number> {
    const { kept, deletedCount } = partition(this.notifications, (row) => row.createdAt < cutoff);
    this.notifications = kept;
    return deletedCount;
  }

  async deleteInboxItemsResolvedBefore(cutoff: Date): Promise<number> {
    const { kept, deletedCount } = partition(
      this.inboxItems,
      (row) => row.status !== 'pending' && row.resolvedAt !== null && row.resolvedAt < cutoff,
    );
    this.inboxItems = kept;
    return deletedCount;
  }

  async deleteWhatsappMessagesBefore(cutoff: Date): Promise<number> {
    const { kept, deletedCount } = partition(this.whatsappMessages, (row) => row.receivedAt < cutoff);
    this.whatsappMessages = kept;
    return deletedCount;
  }

  async deleteWhatsappLinkCodesExpiredBy(now: Date): Promise<number> {
    const { kept, deletedCount } = partition(this.whatsappLinkCodes, (row) => row.expiresAt < now);
    this.whatsappLinkCodes = kept;
    return deletedCount;
  }

  async countUsersWithoutConsentCreatedBefore(cutoff: Date): Promise<number> {
    return this.users.filter((user) => user.consentCount === 0 && user.createdAt < cutoff).length;
  }
}
