import { z } from 'zod';

export const deleteAccountSchema = z
  .object({ password: z.string().max(128).optional() })
  .optional();
export type DeleteAccountBody = z.infer<typeof deleteAccountSchema>;
