import { z } from 'zod';

import { DEFAULT_EXPORT_LOCALE, EXPORT_LOCALES } from '../../../application/workbook/account-workbook-labels';

const MAX_CURRENCY_SYMBOL_LENGTH = 4;

function lastStringValueOf(queryValue: unknown): string | undefined {
  const lastValue = Array.isArray(queryValue) ? queryValue.at(-1) : queryValue;
  return typeof lastValue === 'string' ? lastValue : undefined;
}

export const exportQuerySchema = z.object({
  locale: z.preprocess(lastStringValueOf, z.enum(EXPORT_LOCALES)).catch(DEFAULT_EXPORT_LOCALE),
  currency: z.preprocess(
    lastStringValueOf,
    z
      .string()
      .trim()
      .transform((symbol) => symbol.slice(0, MAX_CURRENCY_SYMBOL_LENGTH))
      .optional(),
  ),
});

export type ExportQuery = z.infer<typeof exportQuerySchema>;
