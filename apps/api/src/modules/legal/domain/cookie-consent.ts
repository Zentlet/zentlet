export const COOKIE_CATEGORIES = ['analytics'] as const;

export type CookieCategory = (typeof COOKIE_CATEGORIES)[number];

export const COOKIE_CONSENT_SOURCES = ['banner', 'settings'] as const;

export type CookieConsentSource = (typeof COOKIE_CONSENT_SOURCES)[number];

export const USER_AGENT_MAX_LENGTH = 512;

export type CookieConsent = {
  id: string;
  visitorId: string;
  userId: string | null;
  granted: CookieCategory[];
  policyVersion: string;
  source: CookieConsentSource;
  userAgent: string | null;
  createdAt: Date;
};

export type NewCookieConsent = Omit<CookieConsent, 'id' | 'createdAt'>;
