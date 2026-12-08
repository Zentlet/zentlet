import { z } from 'zod';

import { amountField } from './budget-fields.schema';

export const budgetLimitSchema = z.object({ amount: amountField });
export type BudgetLimitBody = z.infer<typeof budgetLimitSchema>;
