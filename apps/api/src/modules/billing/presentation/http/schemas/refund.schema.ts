import { z } from 'zod';

export const refundSchema = z.object({
  paymentId: z.uuid(),
  mode: z.enum(['full', 'prorated']),
  revokeAccess: z.boolean().default(false),
});
export type RefundBody = z.infer<typeof refundSchema>;
