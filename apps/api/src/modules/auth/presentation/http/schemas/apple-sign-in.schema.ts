import { z } from 'zod';

const MAX_IDENTITY_TOKEN_LENGTH = 4096;
const MIN_NONCE_LENGTH = 8;
const MAX_NONCE_LENGTH = 256;
const MAX_NAME_LENGTH = 100;

export const appleSignInSchema = z.object({
  identityToken: z.string().min(1).max(MAX_IDENTITY_TOKEN_LENGTH),
  nonce: z.string().min(MIN_NONCE_LENGTH).max(MAX_NONCE_LENGTH),
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH).optional(),
});
export type AppleSignInBody = z.infer<typeof appleSignInSchema>;
