import { z } from 'zod';

import { MAX_ALERTS } from '../../../application/rules/alert.rules';
import { amountField } from './budget-fields.schema';

const MAX_PERCENT = 100;

const budgetAlertSchema = z
  .object({ kind: z.enum(['percent', 'amount']), value: amountField })
  .refine((alert) => alert.kind === 'amount' || (Number.isInteger(alert.value) && alert.value < MAX_PERCENT), {
    path: ['value'],
    message: 'Porcentaje entre 1 y 99',
  });

export const budgetAlertsSchema = z.object({
  alerts: z
    .array(budgetAlertSchema)
    .max(MAX_ALERTS)
    .refine((alerts) => new Set(alerts.map(({ kind, value }) => `${kind}:${value}`)).size === alerts.length, {
      message: 'Alertas repetidas',
    }),
});
export type BudgetAlertsBody = z.infer<typeof budgetAlertsSchema>;
