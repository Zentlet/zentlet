import type { CookieCategory, CookieConsentSource } from '../../../domain/cookie-consent';

export type RecordCookieConsentInput = {
  userId: string | null;
  visitorId: string;
  granted: CookieCategory[];
  policyVersion: string;
  source: CookieConsentSource;
  userAgent: string | null;
};
