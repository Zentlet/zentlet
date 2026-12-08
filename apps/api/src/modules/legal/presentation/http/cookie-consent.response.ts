import type { CookieCategory, CookieConsent } from '../../domain/cookie-consent';

export type RecordedCookieConsentResponse = {
  id: string;
};

export type CookieConsentResponse = {
  granted: CookieCategory[];
  policyVersion: string;
  createdAt: string;
};

export function toCookieConsentResponse(consent: CookieConsent): CookieConsentResponse {
  return {
    granted: consent.granted,
    policyVersion: consent.policyVersion,
    createdAt: consent.createdAt.toISOString(),
  };
}
