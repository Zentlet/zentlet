import { z } from 'zod';

export const syncCookieConsentSchema = z.object({
  visitorId: z.uuid(),
});
export type SyncCookieConsentBody = z.infer<typeof syncCookieConsentSchema>;
