import { describe, expect, it } from 'vitest';

import type { ChatProfile } from '../../domain/chat-profile';
import { emptyMovementDraft } from '../../domain/whatsapp-link/whatsapp-link';
import { createWhatsappReplies } from './whatsapp-replies';
import { translatorFor } from './whatsapp-texts';

const SPANISH: ChatProfile = { name: 'Ana', language: 'es', currencySymbol: 'S/', today: '2026-10-15' };
const ENGLISH: ChatProfile = { ...SPANISH, language: 'en', currencySymbol: '$' };
const categories = [
  { id: 'food', name: 'Comida' },
  { id: 'transport', name: 'Transporte' },
];

const repliesFor = (profile: ChatProfile, userCategories = categories) =>
  createWhatsappReplies(translatorFor(profile.language), profile, userCategories);

describe('whatsapp texts', () => {
  it('copies apps/web texts verbatim, with ICU plurals and the user language', () => {
    expect(translatorFor('es')('undone', { count: 1 })).toBe('↩️ Listo, borré el movimiento.');
    expect(translatorFor('es')('undone', { count: 3 })).toBe('↩️ Listo, borré 3 movimientos.');
    expect(translatorFor('en')('undone', { count: 1 })).toBe('↩️ Done, deleted the entry.');
    expect(translatorFor('en')('undone', { count: 2 })).toBe('↩️ Done, deleted 2 entries.');
    expect(translatorFor('es')('notLinked', { url: 'https://x.test/admin' })).toBe(
      'Hola 👋 Soy el asistente de Zentlet. Para registrar tus gastos por aquí, conecta tu cuenta desde la app en *Ajustes → WhatsApp*.\nhttps://x.test/admin',
    );
    expect(translatorFor('en')('askCategoryMore')).toBe("If it's not on the list, type its name.");
  });

  it('groups the plural count like next-intl but leaves a plain number argument ungrouped', () => {
    expect(translatorFor('en')('undone', { count: 1500 })).toBe('↩️ Done, deleted 1,500 entries.');
    expect(translatorFor('en')('recordedMany', { count: 1500, lines: '' })).toBe('✅ Logged 1500 entries:\n');
  });
});

describe('createWhatsappReplies', () => {
  it('confirms one movement with its day label and an Undo button carrying the movement ids', () => {
    const reply = repliesFor(SPANISH).recorded(
      [{ type: 'income', amount: 1500, categoryId: 'food', description: 'Sueldo', date: '2026-10-10' }],
      ['id-1'],
    );
    expect(reply).toEqual({ kind: 'buttons', text: '✅ Ingreso de S/ 1,500.00 · Comida · 10 oct.', buttons: [{ id: 'undo:id-1', title: 'Deshacer' }] });
  });

  it('confirms in English with the English date format', () => {
    const reply = repliesFor(ENGLISH).recorded(
      [{ type: 'expense', amount: 4.5, categoryId: 'unknown', description: 'Coffee', date: '2026-10-14' }],
      ['id-1'],
    );
    expect(reply).toEqual({ kind: 'buttons', text: '✅ Expense of $ 4.50 · — · yesterday', buttons: [{ id: 'undo:id-1', title: 'Undo' }] });
  });

  it('lists at most 10 categories, truncates long names and invites to type the name when there are more', () => {
    const many = Array.from({ length: 11 }, (_, index) => ({ id: `c${index}`, name: `Categoría número ${index} con nombre largo` }));
    const reply = repliesFor(SPANISH, many).askCategory({ ...emptyMovementDraft(), amount: 12, description: 'Bus' });
    expect(reply).toMatchObject({
      kind: 'list',
      text: '¿En qué categoría pongo Bus (S/ 12.00)?\nSi no está en la lista, escríbeme su nombre.',
      button: 'Ver categorías',
    });
    expect(reply.kind === 'list' && reply.rows).toHaveLength(10);
    expect(reply.kind === 'list' && reply.rows[0]).toEqual({ id: 'cat:c0', title: 'Categoría número 0 con …' });
  });

  it('summarizes totals with the top 3 expense categories', () => {
    const reply = repliesFor(SPANISH).summary(
      {
        count: 4,
        expenseTotal: 100,
        incomeTotal: 0,
        byCategory: { food: { expense: 60, income: 0 }, transport: { expense: 40, income: 0 }, other: { expense: 0, income: 5 } },
      },
      '2026-10-01',
      '2026-10-15',
    );
    expect(reply).toEqual({
      kind: 'text',
      text: '📊 Del 1 oct. al 15 oct.\nGastos: S/ 100.00\nIngresos: S/ 0.00\n\nDonde más gastaste:\n• Comida: S/ 60.00\n• Transporte: S/ 40.00',
    });
  });
});
