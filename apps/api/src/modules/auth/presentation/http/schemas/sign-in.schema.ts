import { z } from 'zod';

import { emailField } from './email.schema';

export const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1),
});
export type SignInBody = z.infer<typeof signInSchema>;
