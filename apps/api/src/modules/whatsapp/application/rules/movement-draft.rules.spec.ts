import { describe, expect, it } from 'vitest';

import { emptyMovementDraft } from '../../domain/whatsapp-link/whatsapp-link';
import {
  mergeKeepingOriginalDescription,
  missingField,
  sanitizeMovement,
  sanitizeMovements,
  splitReady,
  toReadyMovement,
} from './movement-draft.rules';

const categories = [
  { id: 'food', name: 'Comida' },
  { id: 'transport', name: 'Transporte' },
];

describe('sanitizeMovement', () => {
  it('drops invalid amounts, categories and dates', () => {
    expect(
      sanitizeMovement({ type: 'expense', amount: -3, categoryId: 'inventada', description: '  ', date: '2026-02-31' }, categories),
    ).toEqual({ ...emptyMovementDraft(), type: 'expense' });
  });

  it('rounds to cents and keeps what is valid', () => {
    expect(
      sanitizeMovement({ type: 'income', amount: 10.456, categoryId: 'food', description: ' Venta ', date: '2026-10-14' }, categories),
    ).toEqual({ type: 'income', amount: 10.46, categoryId: 'food', description: 'Venta', date: '2026-10-14' });
  });

  it('rejects amounts over the maximum', () => {
    expect(sanitizeMovement({ ...emptyMovementDraft(), amount: 10_000_000_000 }, categories).amount).toBeNull();
  });
});

describe('sanitizeMovements', () => {
  it('keeps at most 5 drafts and drops those with neither amount nor description', () => {
    const drafts = Array.from({ length: 7 }, (_, index) => ({ ...emptyMovementDraft(), amount: index === 0 ? null : index }));
    expect(sanitizeMovements(drafts, categories).map((draft) => draft.amount)).toEqual([1, 2, 3, 4]);
  });
});

describe('drafts', () => {
  const draft = { ...emptyMovementDraft(), description: 'Taxi' };

  it('asks for the amount first and then the category', () => {
    expect(missingField(draft)).toBe('amount');
    expect(missingField({ ...draft, amount: 18 })).toBe('category');
    expect(missingField({ ...draft, amount: 18, categoryId: 'transport' })).toBeNull();
  });

  it('an answer completes the draft without losing the original description', () => {
    expect(mergeKeepingOriginalDescription(draft, { ...emptyMovementDraft(), amount: 18, description: 'otra' })).toMatchObject({
      amount: 18,
      description: 'Taxi',
    });
  });

  it('splits the complete drafts from the pending ones', () => {
    const ready = { ...draft, amount: 18, categoryId: 'transport' };
    expect(splitReady([draft, ready])).toEqual({ ready: [ready], pending: [draft] });
  });

  it('fills type, date and description by default', () => {
    expect(toReadyMovement({ ...emptyMovementDraft(), amount: 5, categoryId: 'food' }, '2026-10-15', categories)).toEqual({
      type: 'expense',
      amount: 5,
      categoryId: 'food',
      description: 'Comida',
      date: '2026-10-15',
    });
  });
});
