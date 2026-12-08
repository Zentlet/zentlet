export const CHAT_LANGUAGES = ['es', 'en'] as const;
export type ChatLanguage = (typeof CHAT_LANGUAGES)[number];

export const DEFAULT_CHAT_LANGUAGE: ChatLanguage = 'es';

export type ChatProfile = {
  name: string;
  language: ChatLanguage;
  currencySymbol: string;
  today: string;
};
