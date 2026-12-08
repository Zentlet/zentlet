const CENTS_PER_UNIT = 100;
const MONEY_NUMBER_LOCALE = 'es-PE';

export function roundToCents(value: number): number {
  return Math.round(value * CENTS_PER_UNIT) / CENTS_PER_UNIT;
}

export function formatMoney(value: number, currencySymbol: string): string {
  const digits = Math.abs(value).toLocaleString(MONEY_NUMBER_LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currencySymbol} ${digits}`;
}
