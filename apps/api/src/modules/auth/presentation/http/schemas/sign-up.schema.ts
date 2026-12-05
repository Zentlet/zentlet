import { z } from 'zod';

import { emailField } from './email.schema';
import { newPasswordField } from './password.schema';

export const signUpSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: emailField,
  password: newPasswordField,
});
export type SignUpBody = z.infer<typeof signUpSchema>;
