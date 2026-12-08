import { z } from 'zod';

import { PAID_PLAN_KEYS } from '../../../domain/plan-catalog';

export const checkoutSchema = z.object({
  planKey: z.enum(PAID_PLAN_KEYS),
});
export type CheckoutBody = z.infer<typeof checkoutSchema>;
