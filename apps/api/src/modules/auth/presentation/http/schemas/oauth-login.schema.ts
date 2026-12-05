import { z } from 'zod';

export const oauthLoginQuerySchema = z.object({
  redirectTo: z.string().optional(),
  legalConsent: z.string().optional(),
});
export type OAuthLoginQuery = z.infer<typeof oauthLoginQuerySchema>;
