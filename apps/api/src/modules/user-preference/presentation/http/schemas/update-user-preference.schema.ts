import { z } from 'zod';

import {
  isValidTimezone,
  SUPPORTED_CURRENCIES,
  SUPPORTED_LANGUAGES,
  TIMEZONE_MAX_LENGTH,
} from '../../../domain/user-preference';

const language = z.enum(SUPPORTED_LANGUAGES);
const currency = z.enum(SUPPORTED_CURRENCIES);
const timezone = z.string().min(1).max(TIMEZONE_MAX_LENGTH).refine(isValidTimezone, 'Zona horaria no válida');
const extrasWithNoRecognizedFields = z.object({});

export const updateUserPreferenceSchema = z
  .object({ language, currency, timezone, extras: extrasWithNoRecognizedFields })
  .partial()
  .strict()
  .refine((update) => Object.keys(update).length > 0, 'Sin cambios');

export type UpdateUserPreferenceBody = z.infer<typeof updateUserPreferenceSchema>;
