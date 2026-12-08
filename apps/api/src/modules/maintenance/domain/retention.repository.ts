export abstract class RetentionRepository {
  abstract deleteUsageLimitsBefore(cutoff: Date): Promise<number>;
  abstract deleteAuthRateLimitsBefore(cutoff: Date): Promise<number>;
  abstract deleteVerificationsExpiredBy(now: Date): Promise<number>;
  abstract deleteNotificationsBefore(cutoff: Date): Promise<number>;
  abstract deleteInboxItemsResolvedBefore(cutoff: Date): Promise<number>;
  abstract deleteWhatsappMessagesBefore(cutoff: Date): Promise<number>;
  abstract deleteWhatsappLinkCodesExpiredBy(now: Date): Promise<number>;
  abstract countUsersWithoutConsentCreatedBefore(cutoff: Date): Promise<number>;
}
