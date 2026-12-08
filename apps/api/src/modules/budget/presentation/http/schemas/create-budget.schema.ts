import { z } from 'zod';

import { isPeriodStart, isSupportedPeriod } from '../../../application/rules/period.rules';
import { amountField, isoDateField } from './budget-fields.schema';

const MAX_CATEGORY_ID_LENGTH = 64;

export const createBudgetSchema = z
  .object({
    id: z.uuid(),
    categoryId: z.string().min(1).max(MAX_CATEGORY_ID_LENGTH),
    listId: z.uuid(),
    kind: z.enum(['recurring', 'once']).default('recurring'),
    periodUnit: z.enum(['week', 'half_month', 'month', 'year']),
    periodCount: z.number().int(),
    startDate: isoDateField,
    amount: amountField,
  })
  .refine((budget) => isSupportedPeriod(budget), { path: ['periodCount'], message: 'Periodo no admitido' })
  .refine((budget) => !isSupportedPeriod(budget) || isPeriodStart(budget, budget.startDate), {
    path: ['startDate'],
    message: 'Debe ser el inicio de un periodo',
  });
export type CreateBudgetBody = z.infer<typeof createBudgetSchema>;
