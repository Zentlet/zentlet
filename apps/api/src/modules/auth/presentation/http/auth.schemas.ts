import { z } from 'zod';

const email = z.email().max(254).trim().toLowerCase();
const newPassword = z.string().min(8).max(128);

export const signInSchema = z.object({
  email,
  password: z.string().min(1),
});
export type SignInBody = z.infer<typeof signInSchema>;

export const signUpSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email,
  password: newPassword,
});
export type SignUpBody = z.infer<typeof signUpSchema>;

export const emailSchema = z.object({ email });
export type EmailBody = z.infer<typeof emailSchema>;

export const verifyEmailSchema = z.object({ token: z.string().min(1) });
export type VerifyEmailBody = z.infer<typeof verifyEmailSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: newPassword,
});
export type ResetPasswordBody = z.infer<typeof resetPasswordSchema>;

export const oauthLoginQuerySchema = z.object({
  redirectTo: z.string().optional(),
  legalConsent: z.string().optional(),
});
export type OAuthLoginQuery = z.infer<typeof oauthLoginQuerySchema>;

export const deleteAccountSchema = z
  .object({ password: z.string().max(128).optional() })
  .optional();
export type DeleteAccountBody = z.infer<typeof deleteAccountSchema>;
