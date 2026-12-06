import { z } from 'zod';

const MAX_FIELD_LENGTH = 4096;

const field = z.string().max(MAX_FIELD_LENGTH).optional();

export const appleCallbackSchema = z.object({
  code: field,
  state: field,
  error: field,
  user: field,
});
export type AppleCallbackBody = z.infer<typeof appleCallbackSchema>;
