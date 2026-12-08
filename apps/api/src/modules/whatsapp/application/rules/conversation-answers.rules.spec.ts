import { describe, expect, it } from 'vitest';

import { emptyConversation } from '../../domain/whatsapp-link/whatsapp-link';
import { categoryChoiceId, parseChoice, undoChoiceId } from './choice.rules';
import { withTurn } from './conversation.rules';
import { firstDayOfMonth, isCalendarIsoDate } from './iso-date.rules';
import { quickAnswer } from './quick-answer.rules';

const categories = [
  { id: 'food', name: 'Comida' },
  { id: 'transport', name: 'Transporte' },
];

describe('quickAnswer', () => {
  it('understands a bare amount when the amount is missing', () => {
    expect(quickAnswer('18', 'amount', categories, 'es')).toMatchObject({ amount: 18 });
    expect(quickAnswer('s/ 18.50', 'amount', categories, 'es')).toMatchObject({ amount: 18.5 });
    expect(quickAnswer('fue el martes con mi primo, como 18', 'amount', categories, 'es')).toBeNull();
  });

  it('understands the category name when the category is missing', () => {
    expect(quickAnswer('comida', 'category', categories, 'es')).toMatchObject({ categoryId: 'food' });
    expect(quickAnswer('ponlo en lo que creas mejor por favor', 'category', categories, 'es')).toBeNull();
  });
});

describe('choices', () => {
  it('round-trips the button ids', () => {
    expect(parseChoice(categoryChoiceId('food'))).toEqual({ kind: 'category', categoryId: 'food' });
    expect(parseChoice(undoChoiceId(['a', 'b']))).toEqual({ kind: 'undo', movementIds: ['a', 'b'] });
    expect(parseChoice('cancel')).toEqual({ kind: 'cancel' });
    expect(parseChoice('undo:')).toBeNull();
    expect(parseChoice('otra-cosa')).toBeNull();
  });
});

describe('withTurn', () => {
  it('keeps only the last 6 messages, each trimmed to 300 characters', () => {
    let conversation = emptyConversation();
    for (let index = 0; index < 10; index++) {
      conversation = withTurn(conversation, 'user', `m${index}`);
    }
    expect(conversation.history.map((turn) => turn.text)).toEqual(['m4', 'm5', 'm6', 'm7', 'm8', 'm9']);
    expect(withTurn(emptyConversation(), 'bot', ` ${'x'.repeat(400)} `).history[0].text).toHaveLength(300);
  });
});

describe('iso dates', () => {
  it('accepts only real calendar dates between 1900 and 2100', () => {
    expect(isCalendarIsoDate('2026-10-14')).toBe(true);
    expect(isCalendarIsoDate('2026-02-31')).toBe(false);
    expect(isCalendarIsoDate('ayer')).toBe(false);
    expect(isCalendarIsoDate('2101-01-01')).toBe(false);
  });

  it('finds the first day of the month', () => {
    expect(firstDayOfMonth('2026-10-15')).toBe('2026-10-01');
  });
});
