import { z } from 'zod';

const GRANT_MAX_LENGTH = 4096;

export const completeGmailConnectSchema = z.object({
  grant: z.string().min(1).max(GRANT_MAX_LENGTH),
});

export type CompleteGmailConnectBody = z.infer<typeof completeGmailConnectSchema>;
