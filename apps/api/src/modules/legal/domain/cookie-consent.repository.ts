import type { CookieConsent, NewCookieConsent } from './cookie-consent';

export abstract class CookieConsentRepository {
  abstract insert(consent: NewCookieConsent): Promise<CookieConsent>;
  abstract claimUnownedConsentsOfVisitor(visitorId: string, userId: string): Promise<void>;
  abstract findLatestForUser(userId: string): Promise<CookieConsent | null>;
}
