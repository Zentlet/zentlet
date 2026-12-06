import { z } from 'zod';
import { emailField } from './email.schema';

const MAX_REDIRECT_LENGTH = 512;
const MAX_TOKEN_LENGTH = 256;
const MAX_CODE_LENGTH = 32;

export const requestMagicLinkSchema = z.object({
  email: emailField,
  redirectTo: z.string().max(MAX_REDIRECT_LENGTH).optional(),
});
export type RequestMagicLinkBody = z.infer<typeof requestMagicLinkSchema>;

export const consumeMagicLinkSchema = z.object({
  token: z.string().min(1).max(MAX_TOKEN_LENGTH),
});
export type ConsumeMagicLinkBody = z.infer<typeof consumeMagicLinkSchema>;

export const signInCodeSchema = z.object({
  email: emailField,
  code: z.string().min(1).max(MAX_CODE_LENGTH),
});
export type SignInCodeBody = z.infer<typeof signInCodeSchema>;
