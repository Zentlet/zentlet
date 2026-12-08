import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { inferIncomeFromWords, matchCategory } from './category-matching';
import { parseEntry } from './parse-entry';

const spanishCategories = [
  { id: 'food', name: 'Comida' },
  { id: 'transport', name: 'Transporte' },
  { id: 'health', name: 'Salud' },
  { id: 'salary', name: 'Sueldo' },
];

const englishCategories = [
  { id: 'food', name: 'Food' },
  { id: 'transport', name: 'Transport' },
  { id: 'health', name: 'Salud' },
  { id: 'salary', name: 'Salary' },
];

const parseSpanish = (text: string) => parseEntry(text, spanishCategories);
const parseEnglish = (text: string) => parseEntry(text, englishCategories, 'en');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 8, 24, 12));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('parseEntry in Spanish · amount', () => {
  it.each([
    ['gasté 35 soles en almuerzo', 35],
    ['taxi 12.50', 12.5],
    ['taxi 12,50', 12.5],
    ['almuerzo 35 con 50', 35.5],
    ['alquiler 2.500 soles', 2500],
    ['me pagaron 3 mil de sueldo', 3000],
    ['gasté cien soles en el mercado', 100],
    ['2 lucas en ropa', 2000],
  ])('«%s» → %d', (text, amount) => {
    expect(parseSpanish(text).amount).toBe(amount);
  });

  it('«millones» is not mistaken for «mil»', () => {
    expect(parseSpanish('me depositaron 2 millones')).toMatchObject({ amount: 2_000_000 });
    expect(parseSpanish('me depositaron 2 millones').description).not.toMatch(/lones/i);
    expect(parseSpanish('gané un millón').amount).not.toBe(1000);
  });

  it('a word that starts like a multiplier does not multiply', () => {
    expect(parseSpanish('compré 3 kilos de arroz').amount).toBe(3);
    expect(parseSpanish('compré 3 kilos de arroz').description).toMatch(/kilos/i);
    expect(parseSpanish('pedí 3 milanesas').amount).toBe(3);
  });

  it('never invents an amount without a figure', () => {
    expect(parseSpanish('almuerzo con amigos').amount).toBeNull();
  });
});

describe('parseEntry in Spanish · date', () => {
  it.each([
    ['taxi 10', '2026-09-24'],
    ['ayer gasté 20 en almuerzo', '2026-09-23'],
    ['anteayer pagué 15 de taxi', '2026-09-22'],
    ['el lunes gasté 8 en café', '2026-09-21'],
    ['el 5 de septiembre compré ropa por 90', '2026-09-05'],
    ['el 5 de setiembre compré ropa por 90', '2026-09-05'],
  ])('«%s» → %s', (text, date) => {
    expect(parseSpanish(text).transactionDate).toBe(date);
  });

  it('a date that does not exist does not overflow into the next month', () => {
    expect(parseSpanish('el 31 de febrero pagué 10').transactionDate).toBe('2026-09-24');
    expect(parseSpanish('el 31 de abril pagué 10').transactionDate).toBe('2026-09-24');
  });

  it("today's weekday means last week", () => {
    expect(parseSpanish('el jueves gasté 8 en café').transactionDate).toBe('2026-09-17');
  });

  it('an exact date in the future means last year', () => {
    expect(parseSpanish('el 3 de diciembre pagué 40').transactionDate).toBe('2025-12-03');
  });
});

describe('parseEntry in Spanish · type, category and description', () => {
  it('a dictated expense is clean and in its category', () => {
    expect(parseSpanish('ayer gasté 35 soles en almuerzo')).toMatchObject({ type: 'expense', description: 'Almuerzo', categoryId: 'food' });
  });

  it('recognizes income by the word or the verb', () => {
    expect(parseSpanish('me pagaron 3 mil de sueldo')).toMatchObject({ type: 'income', categoryId: 'salary' });
    expect(parseSpanish('recibí 200 de un trabajo').type).toBe('income');
  });

  it('uses synonyms when the category name does not appear', () => {
    expect(parseSpanish('uber 18 soles').categoryId).toBe('transport');
    expect(parseSpanish('farmacia 25').categoryId).toBe('health');
  });

  it('leaves the category empty without enough hint', () => {
    expect(parseSpanish('cosas varias 30').categoryId).toBeNull();
  });
});

describe('parseEntry in English', () => {
  it.each([
    ['spent 35 dollars on lunch', 35],
    ['$20 for coffee', 20],
    ['rent 2,500', 2500],
    ['got paid 3 grand salary', 3000],
    ['lunch 35 and 50 cents', 35.5],
    ['spent fifty dollars at the market', 50],
  ])('«%s» → %d', (text, amount) => {
    expect(parseEnglish(text).amount).toBe(amount);
  });

  it.each([
    ['yesterday I spent 20 on lunch', '2026-09-23'],
    ['day before yesterday paid 15 for a taxi', '2026-09-22'],
    ['on monday spent 8 on coffee', '2026-09-21'],
    ['september 5th bought clothes for 90', '2026-09-05'],
    ['on the 5th of september bought clothes for 90', '2026-09-05'],
  ])('«%s» → %s', (text, date) => {
    expect(parseEnglish(text).transactionDate).toBe(date);
  });

  it('cleans the description and finds the category, also through synonyms', () => {
    expect(parseEnglish('yesterday I spent 35 dollars on lunch')).toMatchObject({ type: 'expense', categoryId: 'food', description: 'Lunch' });
    expect(parseEnglish('I paid 12.50 for a taxi').description).toBe('Taxi');
    expect(parseEnglish('got paid 3 grand salary')).toMatchObject({ type: 'income', categoryId: 'salary' });
    expect(parseEnglish('pharmacy 25').categoryId).toBe('health');
  });
});

describe('category matching', () => {
  it('ignores accents and case, and needs words of at least 3 letters', () => {
    expect(matchCategory('SALÚD', spanishCategories)).toBe('health');
    expect(matchCategory('de a', spanishCategories)).toBeNull();
  });

  it('detects income words', () => {
    expect(inferIncomeFromWords('sueldo de septiembre')).toBe('income');
    expect(inferIncomeFromWords('transporte al trabajo')).toBeNull();
  });
});
