import { Injectable } from '@nestjs/common';

import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { RetentionRepository } from '../../../domain/retention.repository';
import type { DeletedCounts, RunCleanupOutput } from './run-cleanup.output';

const DAY_MS = 24 * 60 * 60 * 1000;

const RETENTION_DAYS = {
  notifications: 90,
  resolvedInboxItems: 30,
  whatsappMessages: 7,
} as const;

const SESSIONS_LEFT_TO_AUTH_SESSION_STORE = 0;

const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS);

@Injectable()
export class RunCleanupUseCase {
  constructor(
    private readonly retentionRepository: RetentionRepository,
    private readonly logger: Logger,
  ) {}

  async execute(): Promise<RunCleanupOutput> {
    const now = new Date();
    const dayAgo = daysBefore(now, 1);
    const repository = this.retentionRepository;

    const [
      usageLimits,
      authRateLimits,
      verifications,
      notifications,
      inboxItems,
      whatsappMessages,
      whatsappLinkCodes,
      usersWithoutConsent,
    ] = await Promise.all([
      repository.deleteUsageLimitsBefore(dayAgo),
      repository.deleteAuthRateLimitsBefore(dayAgo),
      repository.deleteVerificationsExpiredBy(now),
      repository.deleteNotificationsBefore(daysBefore(now, RETENTION_DAYS.notifications)),
      repository.deleteInboxItemsResolvedBefore(daysBefore(now, RETENTION_DAYS.resolvedInboxItems)),
      repository.deleteWhatsappMessagesBefore(daysBefore(now, RETENTION_DAYS.whatsappMessages)),
      repository.deleteWhatsappLinkCodesExpiredBy(now),
      repository.countUsersWithoutConsentCreatedBefore(dayAgo),
    ]);

    const deleted: DeletedCounts = {
      usageLimits,
      authRateLimits,
      sessions: SESSIONS_LEFT_TO_AUTH_SESSION_STORE,
      verifications,
      notifications,
      inboxItems,
      whatsappMessages,
      whatsappLinkCodes,
    };
    this.logger.info(deleted, 'cron.cleanup');
    if (usersWithoutConsent > 0) {
      this.logger.warn({ count: usersWithoutConsent }, 'legal.users_without_consent');
    }

    return { deleted, usersWithoutConsent };
  }
}
