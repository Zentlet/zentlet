import type { Currency, Language, UserPreference } from '../../domain/user-preference';

export type UserPreferenceResponse = {
  language: Language;
  currency: Currency;
  timezone: string;
  extras: Record<string, never>;
};

export function toUserPreferenceResponse(preference: UserPreference): UserPreferenceResponse {
  return {
    language: preference.language,
    currency: preference.currency,
    timezone: preference.timezone,
    extras: {},
  };
}
