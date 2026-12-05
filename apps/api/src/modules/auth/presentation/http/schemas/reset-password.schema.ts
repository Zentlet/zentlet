import { z } from 'zod';

import { newPasswordField } from './password.schema';

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: newPasswordField,
});
export type ResetPasswordBody = z.infer<typeof resetPasswordSchema>;
