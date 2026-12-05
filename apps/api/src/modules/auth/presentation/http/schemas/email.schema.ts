import { z } from 'zod';

export const emailField = z.email().max(254).trim().toLowerCase();

export const emailSchema = z.object({ email: emailField });
export type EmailBody = z.infer<typeof emailSchema>;
