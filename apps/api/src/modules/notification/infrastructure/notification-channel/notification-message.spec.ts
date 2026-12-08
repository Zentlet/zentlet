import { describe, expect, it } from 'vitest';

import { notificationMessage } from './notification-message';

function budgetAlert(spent: number, limit: number, currency: string) {
  return { type: 'budget.alert', data: { budgetId: 'b1', categoryName: 'C', currency, spent, limit, periodFrom: '2026-09-01' } };
}

describe('notificationMessage', () => {
  it('formats the amounts with the currency symbol and the rounded percent', () => {
    expect(notificationMessage('es', { type: 'budget.alert', data: { ...budgetAlert(905, 1000, 'PEN').data, categoryName: 'Comida' } })).toEqual({
      title: 'Te acercas a tu límite en Comida',
      body: 'Llevas S/ 905.00 de S/ 1,000.00 (91 %).',
    });
  });

  it.each([
    [0, 1000, 'EUR', "You've spent € 0.00 of € 1,000.00 (0%)."],
    [123456, 10, 'COP', "You've spent $COP 123,456.00 of $COP 10.00 (1234560%)."],
    [-50, 1000, 'XYZ', "You've spent XYZ 50.00 of XYZ 1,000.00 (-5%)."],
    [999.995, 1000, 'PEN', "You've spent S/ 1,000.00 of S/ 1,000.00 (100%)."],
  ])('writes %d of %d %s like apps/web', (spent, limit, currency, body) => {
    expect(notificationMessage('en', budgetAlert(spent, limit, currency))).toEqual({
      title: "You're close to your C limit",
      body,
    });
  });

  it('has no message for an unknown type', () => {
    expect(notificationMessage('es', { type: 'unknown.type', data: {} })).toBeNull();
  });
});
