import { z } from 'zod';

export const trustInboxSenderSchema = z.object({
  address: z.string().trim().min(3).max(254),
});
export type TrustInboxSenderBody = z.infer<typeof trustInboxSenderSchema>;
