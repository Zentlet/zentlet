import { z } from 'zod';

import { appleSignInSchema } from './apple-sign-in.schema';
import { signInSchema } from './sign-in.schema';

const MAX_CODE_LENGTH = 64;
const MAX_REFRESH_TOKEN_LENGTH = 512;

const secondFactorField = z
  .object({
    code: z.string().trim().min(1).max(MAX_CODE_LENGTH).optional(),
    recoveryCode: z.string().trim().min(1).max(MAX_CODE_LENGTH).optional(),
  })
  .optional();

export const tokenSignInSchema = signInSchema.extend({
  secondFactor: secondFactorField,
});
export type TokenSignInBody = z.infer<typeof tokenSignInSchema>;

export const appleTokenSignInSchema = appleSignInSchema.extend({
  secondFactor: secondFactorField,
});
export type AppleTokenSignInBody = z.infer<typeof appleTokenSignInSchema>;

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1).max(MAX_REFRESH_TOKEN_LENGTH),
});
export type RefreshTokenBody = z.infer<typeof refreshTokenSchema>;
