import { z } from 'zod';

const MAX_CODE_LENGTH = 64;

const codeField = z.string().trim().min(1).max(MAX_CODE_LENGTH);

export const confirmMfaSchema = z.object({ code: codeField });
export type ConfirmMfaBody = z.infer<typeof confirmMfaSchema>;

export const verifyMfaSchema = z
  .object({
    code: codeField.optional(),
    recoveryCode: codeField.optional(),
  })
  .refine((body) => body.code || body.recoveryCode, {
    message: 'A code or a recovery code is required',
  });
export type VerifyMfaBody = z.infer<typeof verifyMfaSchema>;

export const disableMfaSchema = confirmMfaSchema;
export type DisableMfaBody = ConfirmMfaBody;
