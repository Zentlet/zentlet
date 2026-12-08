import { serverDaysAgoAtNoon, serverTodayAtNoon, toServerLocalIsoDate } from './server-calendar';
import type { SpokenLanguage } from './spoken-language';
import { normalizeText } from './text-folding';

export type SpokenDate = {
  isoDate: string;
  match: string;
};

const MONTH_ALIASES = new Map([['setiembre', 'septiembre']]);
const MAX_DAY = 31;
const DAYS_IN_WEEK = 7;
const NOON = 12;

function exactDate(day: number, monthName: string, language: SpokenLanguage): string | null {
  const month = language.months.indexOf(MONTH_ALIASES.get(monthName) ?? monthName);
  if (month < 0 || day < 1 || day > MAX_DAY) {
    return null;
  }
  const today = serverTodayAtNoon();
  const date = new Date(today.getFullYear(), month, day, NOON);
  if (date > today) {
    date.setFullYear(date.getFullYear() - 1);
  }
  if (date.getMonth() !== month) {
    return null;
  }
  return toServerLocalIsoDate(date);
}

function findExactDate(clean: string, language: SpokenLanguage): SpokenDate | null {
  const found = language.exactDate.exec(clean);
  if (!found) {
    return null;
  }
  const [match, dayFirst, monthAfter, monthFirst, dayAfter] = found;
  const isoDate = exactDate(Number(dayFirst ?? dayAfter), monthAfter ?? monthFirst, language);
  return isoDate ? { isoDate, match } : null;
}

function findRelativeDate(clean: string, language: SpokenLanguage): SpokenDate | null {
  const relative = language.relativeDates.find(({ pattern }) => pattern.test(clean));
  if (!relative) {
    return null;
  }
  return { isoDate: toServerLocalIsoDate(serverDaysAgoAtNoon(relative.daysAgo)), match: relative.match };
}

function findWeekday(clean: string, language: SpokenLanguage): SpokenDate | null {
  const found = language.weekday.exec(clean);
  if (!found) {
    return null;
  }
  const target = language.days.indexOf(found[1]);
  const daysAgo = (serverTodayAtNoon().getDay() - target + DAYS_IN_WEEK) % DAYS_IN_WEEK || DAYS_IN_WEEK;
  return { isoDate: toServerLocalIsoDate(serverDaysAgoAtNoon(daysAgo)), match: found[0] };
}

export function findSpokenDate(text: string, language: SpokenLanguage): SpokenDate | null {
  const clean = normalizeText(text);
  return findExactDate(clean, language) ?? findRelativeDate(clean, language) ?? findWeekday(clean, language);
}
