import { afterEach, describe, expect, it, vi } from 'vitest';

import { generateMovementId } from '../../../domain/whatsapp-ledger/movement-id';
import type { MovementDraft } from '../../../domain/whatsapp-link/whatsapp-link';
import { translatorFor } from '../../replies/whatsapp-texts';
import {
  APP_URL,
  PHONE,
  setupHandleIncomingMessage,
  SPANISH_PROFILE,
  TODAY,
  USER,
  VALID_LINK_CODE,
} from './handle-incoming-message.fakes';
import type { HandleIncomingMessageInput } from './handle-incoming-message.input';

const es = translatorFor('es');
const en = translatorFor('en');

let messageCounter = 0;
const text = (body: string, phone = PHONE): HandleIncomingMessageInput => ({ id: `wamid.${++messageCounter}`, phone, kind: 'text', text: body });
const choice = (choiceId: string): HandleIncomingMessageInput => ({ id: `wamid.${++messageCounter}`, phone: PHONE, kind: 'choice', choiceId });

const draft = (fields: Partial<MovementDraft>): MovementDraft => ({
  type: null,
  amount: null,
  categoryId: null,
  description: null,
  date: null,
  ...fields,
});

const aiSays = (fields: Record<string, unknown>) => ({ intent: 'record', movements: [], period: null, reply: null, ...fields });
const aiRecords = (...movements: Partial<MovementDraft>[]) => aiSays({ movements: movements.map(draft) });

afterEach(() => {
  vi.useRealTimers();
});

describe('HandleIncomingMessageUseCase · linking', () => {
  it('answers an unknown number with the link to the app, in Spanish, and nothing else', async () => {
    const { useCase, messenger, generator } = await setupHandleIncomingMessage({ linked: false });

    expect(await useCase.execute(text('almuerzo 25'))).toBe('stranger');
    expect(messenger.sent).toEqual([
      {
        kind: 'text',
        text: `Hola 👋 Soy el asistente de Zentlet. Para registrar tus gastos por aquí, conecta tu cuenta desde la app en *Ajustes → WhatsApp*.\n${APP_URL}/admin`,
      },
    ]);
    expect(generator?.calls).toBe(0);
  });

  it('links the number with a valid code and greets the user by name in their language', async () => {
    const { useCase, links, messenger, ledger } = await setupHandleIncomingMessage({ linked: false });
    ledger.profileValue = { ...SPANISH_PROFILE, language: 'en' };

    expect(await useCase.execute(text(`vincular ${VALID_LINK_CODE}`))).toBe('linked');
    expect((await links.findByPhone(PHONE))?.userId).toBe(USER);
    expect(messenger.sent).toEqual([{ kind: 'text', text: en('linked', { name: 'Ana' }) }]);
    expect(messenger.sent[0].text).toContain('✅ All set, Ana!');
  });

  it('does not link anything with an invalid code', async () => {
    const { useCase, links, messenger } = await setupHandleIncomingMessage({ linked: false });

    expect(await useCase.execute(text('vincular AAAA-BBBB'))).toBe('linked');
    expect(await links.findByPhone(PHONE)).toBeNull();
    expect(messenger.sent).toEqual([
      { kind: 'text', text: 'Ese código no es válido o ya venció. Genera uno nuevo desde la app en *Ajustes → WhatsApp*.' },
    ]);
  });

  it('limits link attempts to 5 per hour per number with the key apps/web uses', async () => {
    const { useCase, links, messenger, rateLimit } = await setupHandleIncomingMessage({ linked: false });
    rateLimit.exhaust(`whatsapp-link:${PHONE}`);

    await useCase.execute(text(`vincular ${VALID_LINK_CODE}`));

    expect(await links.findByPhone(PHONE)).toBeNull();
    expect(messenger.sent).toEqual([{ kind: 'text', text: es('linkLimited') }]);
    expect(rateLimit.hits).toContainEqual({ key: `whatsapp-link:${PHONE}`, limit: 5, windowMs: 3_600_000 });
  });

  it('unlinks on «desvincular» and does not store the conversation', async () => {
    const { useCase, links, messenger } = await setupHandleIncomingMessage();

    await useCase.execute(text('Desvincular'));

    expect(await links.findByUserId(USER)).toBeNull();
    expect(links.savedConversations).toEqual([]);
    expect(messenger.sent).toEqual([{ kind: 'text', text: es('unlinked') }]);
  });
});

describe('HandleIncomingMessageUseCase · per-number throttles and read receipts', () => {
  it('ignores a message repeated by Meta', async () => {
    const { useCase, ledger } = await setupHandleIncomingMessage({
      aiOutputs: [aiRecords({ type: 'expense', amount: 25, categoryId: 'food', description: 'Almuerzo' })],
    });
    const message = text('almuerzo 25');

    expect(await useCase.execute(message)).toBe('handled');
    expect(await useCase.execute(message)).toBe('duplicate');
    expect(ledger.recorded).toHaveLength(1);
  });

  it('drops messages over 20 per minute per number without answering, using the key apps/web uses', async () => {
    const { useCase, messenger, rateLimit } = await setupHandleIncomingMessage();
    rateLimit.exhaust(`whatsapp:${PHONE}`);

    expect(await useCase.execute(text('ayuda'))).toBe('throttled');
    expect(messenger.sent).toEqual([]);
    expect(messenger.readMessageIds).toEqual([]);
    expect(rateLimit.hits).toContainEqual({ key: `whatsapp:${PHONE}`, limit: 20, windowMs: 60_000 });
  });

  it('answers an unknown number at most 3 times a day with the key apps/web uses', async () => {
    const { useCase, messenger, rateLimit } = await setupHandleIncomingMessage({ linked: false });

    for (let attempt = 0; attempt < 4; attempt++) {
      await useCase.execute(text('hola'));
    }

    expect(messenger.sent).toHaveLength(3);
    expect(rateLimit.hits).toContainEqual({ key: `whatsapp-stranger:${PHONE}`, limit: 3, windowMs: 86_400_000 });
  });

  it('marks every accepted message as read before answering', async () => {
    const { useCase, messenger } = await setupHandleIncomingMessage();
    const message = text('ayuda');

    await useCase.execute(message);

    expect(messenger.readMessageIds).toEqual([message.id]);
  });
});

describe('HandleIncomingMessageUseCase · language', () => {
  it('answers a linked user in English when that is their preferred language', async () => {
    const { useCase, ledger, messenger } = await setupHandleIncomingMessage();
    ledger.profileValue = { ...SPANISH_PROFILE, language: 'en' };

    await useCase.execute(text('help'));

    expect(messenger.sent).toEqual([{ kind: 'text', text: en('help') }]);
    expect(messenger.sent[0].text.startsWith("Here's what I can do:")).toBe(true);
  });

  it('answers in Spanish by default', async () => {
    const { useCase, messenger } = await setupHandleIncomingMessage();

    await useCase.execute(text('ayuda'));

    expect(messenger.sent[0].text.startsWith('Esto es lo que puedo hacer:')).toBe(true);
  });
});

describe('HandleIncomingMessageUseCase · recording', () => {
  it('records a complete movement with a stable id, on the user local today, and offers undo', async () => {
    const { useCase, ledger, messenger } = await setupHandleIncomingMessage({
      aiOutputs: [aiRecords({ type: 'expense', amount: 25, categoryId: 'food', description: 'Almuerzo' })],
    });
    const message = text('almuerzo 25');

    await useCase.execute(message);

    const movementId = generateMovementId(message.id, 0);
    expect(ledger.recorded).toEqual([
      {
        userId: USER,
        movementId,
        movement: { type: 'expense', amount: 25, categoryId: 'food', description: 'Almuerzo', date: TODAY },
      },
    ]);
    expect(messenger.sent).toEqual([
      {
        kind: 'buttons',
        text: '✅ Gasto de S/ 25.00 · Comida · hoy',
        buttons: [{ id: `undo:${movementId}`, title: 'Deshacer' }],
      },
    ]);
  });

  it('labels a movement dated yesterday by the AI as «ayer»', async () => {
    const { useCase, ledger, messenger } = await setupHandleIncomingMessage({
      aiOutputs: [aiRecords({ type: 'expense', amount: 18, categoryId: 'transport', description: 'Taxi', date: '2026-10-14' })],
    });

    await useCase.execute(text('taxi 18 ayer'));

    expect(ledger.recorded[0].movement.date).toBe('2026-10-14');
    expect(messenger.sent[0].text).toBe('✅ Gasto de S/ 18.00 · Transporte · ayer');
  });

  it('asks for the amount with a Cancel button, then for the category with a list, and records the list choice', async () => {
    const { useCase, ledger, messenger, links, generator } = await setupHandleIncomingMessage({
      aiOutputs: [aiRecords({ type: 'expense', description: 'Taxi' })],
    });

    await useCase.execute(text('gasté en taxi'));
    expect(messenger.sent.at(-1)).toEqual({
      kind: 'buttons',
      text: '¿Cuánto fue Taxi?',
      buttons: [{ id: 'cancel', title: 'Cancelar' }],
    });
    expect((await links.conversationOf(USER))?.drafts).toHaveLength(1);

    await useCase.execute(text('18'));
    expect(generator?.calls).toBe(1);
    expect(messenger.sent.at(-1)).toEqual({
      kind: 'list',
      text: '¿En qué categoría pongo Taxi (S/ 18.00)?',
      button: 'Ver categorías',
      rows: [
        { id: 'cat:food', title: 'Comida' },
        { id: 'cat:transport', title: 'Transporte' },
      ],
    });

    const pick = choice('cat:transport');
    await useCase.execute(pick);
    expect(ledger.recorded.at(-1)).toEqual({
      userId: USER,
      movementId: generateMovementId(pick.id, 0),
      movement: { type: 'expense', amount: 18, categoryId: 'transport', description: 'Taxi', date: TODAY },
    });
    const conversation = await links.conversationOf(USER);
    expect(conversation?.drafts).toEqual([]);
    expect(conversation?.lastRecorded).toEqual([generateMovementId(pick.id, 0)]);
  });

  it('asks a generic amount question when the draft has no description', async () => {
    const { useCase, messenger } = await setupHandleIncomingMessage({
      conversation: { drafts: [draft({ type: 'expense' })], lastRecorded: [], history: [] },
    });

    await useCase.execute(choice('cat:food'));

    expect(messenger.sent).toEqual([
      { kind: 'buttons', text: '¿De cuánto fue el movimiento?', buttons: [{ id: 'cancel', title: 'Cancelar' }] },
    ]);
  });

  it('records the complete movements of a message with several and keeps the rest as drafts', async () => {
    const { useCase, ledger, messenger, links } = await setupHandleIncomingMessage({
      aiOutputs: [
        aiRecords(
          { type: 'expense', amount: 45, categoryId: 'food', description: 'Mercado' },
          { type: 'expense', amount: 12, categoryId: 'transport', description: 'Bus' },
          { type: 'income', amount: 1200, description: 'Sueldo' },
        ),
      ],
    });
    const message = text('45 mercado, 12 de bus y me pagaron 1200');

    await useCase.execute(message);

    expect(ledger.recorded.map(({ movementId }) => movementId)).toEqual([
      generateMovementId(message.id, 0),
      generateMovementId(message.id, 1),
    ]);
    expect(messenger.sent.map((reply) => reply.kind)).toEqual(['buttons', 'list']);
    expect(messenger.sent[0].text).toBe('✅ Registré 2 movimientos:\n• Gasto S/ 45.00 · Comida\n• Gasto S/ 12.00 · Transporte');
    expect(messenger.sent[0]).toMatchObject({
      buttons: [{ id: `undo:${generateMovementId(message.id, 0)},${generateMovementId(message.id, 1)}`, title: 'Deshacer' }],
    });
    expect((await links.conversationOf(USER))?.drafts).toEqual([draft({ type: 'income', amount: 1200, description: 'Sueldo' })]);
  });

  it('keeps at most 5 drafts from one message', async () => {
    const sixDrafts = Array.from({ length: 6 }, (_, index) => ({ type: 'expense' as const, description: `Gasto ${index}` }));
    const { useCase, links } = await setupHandleIncomingMessage({ aiOutputs: [aiRecords(...sixDrafts)] });

    await useCase.execute(text('seis gastos'));

    expect((await links.conversationOf(USER))?.drafts).toHaveLength(5);
  });

  it('discards a category id invented by the AI and asks for the category', async () => {
    const { useCase, ledger, messenger } = await setupHandleIncomingMessage({
      aiOutputs: [aiRecords({ type: 'expense', amount: 30, categoryId: 'no-existe', description: 'Regalo' })],
    });

    await useCase.execute(text('regalo 30'));

    expect(ledger.recorded).toEqual([]);
    expect(messenger.sent[0]).toMatchObject({ kind: 'list' });
  });

  it('asks the category again when the ledger rejects the movement', async () => {
    const { useCase, ledger, messenger, links } = await setupHandleIncomingMessage({
      aiOutputs: [aiRecords({ type: 'expense', amount: 25, categoryId: 'food', description: 'Almuerzo' })],
    });
    ledger.recordOutcome = 'rejected';

    await useCase.execute(text('almuerzo 25'));

    expect(messenger.sent).toEqual([expect.objectContaining({ kind: 'list', text: '¿En qué categoría pongo Almuerzo (S/ 25.00)?' })]);
    expect((await links.conversationOf(USER))?.drafts).toEqual([
      draft({ type: 'expense', amount: 25, categoryId: null, description: 'Almuerzo' }),
    ]);
  });

  it('tells the user to create a category when they have none', async () => {
    const { useCase, ledger, messenger } = await setupHandleIncomingMessage({ aiOutputs: [aiRecords({ amount: 30, description: 'Regalo' })] });
    ledger.categoriesValue = [];

    await useCase.execute(text('regalo 30'));

    expect(messenger.sent).toEqual([{ kind: 'text', text: es('noCategories') }]);
  });

  it('answers a pending category by name without calling the AI', async () => {
    const { useCase, ledger, generator } = await setupHandleIncomingMessage({
      conversation: { drafts: [draft({ type: 'expense', amount: 18, description: 'Taxi' })], lastRecorded: [], history: [] },
    });

    await useCase.execute(text('transporte'));

    expect(generator?.calls).toBe(0);
    expect(ledger.recorded[0].movement).toMatchObject({ amount: 18, categoryId: 'transport', description: 'Taxi' });
  });

  it('merges the AI answer into the pending draft', async () => {
    const { useCase, ledger } = await setupHandleIncomingMessage({
      conversation: { drafts: [draft({ type: 'expense', amount: 18, description: 'Taxi' })], lastRecorded: [], history: [] },
      aiOutputs: [aiSays({ intent: 'answer', movements: [draft({ categoryId: 'transport', date: '2026-10-14' })] })],
    });

    await useCase.execute(text('ponlo en lo que creas mejor por favor, fue ayer'));

    expect(ledger.recorded[0].movement).toEqual({
      type: 'expense',
      amount: 18,
      categoryId: 'transport',
      description: 'Taxi',
      date: '2026-10-14',
    });
  });

  it('uses the local parser when the AI is not available', async () => {
    const { useCase, ledger } = await setupHandleIncomingMessage({ aiConfigured: false });

    await useCase.execute(text('comida 25'));

    expect(ledger.recorded[0].movement).toMatchObject({ amount: 25, categoryId: 'food', date: TODAY });
  });

  it('dates «ayer» with the local parser when the AI is not available', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 15, 12));
    const { useCase, ledger } = await setupHandleIncomingMessage({ aiShouldFail: true });

    await useCase.execute(text('ayer gasté 20 en comida'));

    expect(ledger.recorded[0].movement).toMatchObject({ amount: 20, categoryId: 'food', date: '2026-10-14' });
  });

  it('says it did not understand when there is no AI and no amount', async () => {
    const { useCase, ledger, messenger } = await setupHandleIncomingMessage({ aiShouldFail: true });

    await useCase.execute(text('hola qué tal'));

    expect(ledger.recorded).toEqual([]);
    expect(messenger.sent).toEqual([{ kind: 'text', text: es('notUnderstood') }]);
  });

  it('asks to wait when the AI quota is exhausted on a text message, without calling the AI', async () => {
    const { useCase, messenger, rateLimit, generator } = await setupHandleIncomingMessage({
      aiOutputs: [aiRecords({ type: 'expense', amount: 25, categoryId: 'food' })],
    });
    rateLimit.exhaust(`ai:${USER}`);

    await useCase.execute(text('almuerzo 25'));

    expect(messenger.sent).toEqual([{ kind: 'text', text: 'Estoy recibiendo muchos mensajes. Inténtalo de nuevo en un minuto.' }]);
    expect(generator?.calls).toBe(0);
  });

  it('tells the user something went wrong and propagates the error when recording throws', async () => {
    const { useCase, ledger, messenger, links } = await setupHandleIncomingMessage({
      aiOutputs: [aiRecords({ type: 'expense', amount: 25, categoryId: 'food', description: 'Almuerzo' })],
    });
    ledger.recordOutcome = new Error('db down');

    await expect(useCase.execute(text('almuerzo 25'))).rejects.toThrow('db down');
    expect(messenger.sent).toEqual([{ kind: 'text', text: 'Algo salió mal. Inténtalo de nuevo en un momento.' }]);
    expect(links.savedConversations).toEqual([]);
  });
});

describe('HandleIncomingMessageUseCase · undo, cancel, help and summaries', () => {
  it('the undo button deletes exactly those movements', async () => {
    const { useCase, ledger, messenger } = await setupHandleIncomingMessage();

    await useCase.execute(choice('undo:a,b'));

    expect(ledger.removeRequests).toEqual([{ userId: USER, movementIds: ['a', 'b'] }]);
    expect(messenger.sent).toEqual([{ kind: 'text', text: '↩️ Listo, borré 2 movimientos.' }]);
  });

  it('«deshacer» deletes the last recorded movements and forgets them', async () => {
    const { useCase, ledger, messenger, links } = await setupHandleIncomingMessage({
      conversation: { drafts: [], lastRecorded: ['tx-1'], history: [] },
    });

    await useCase.execute(text('Deshacer'));

    expect(ledger.removeRequests).toEqual([{ userId: USER, movementIds: ['tx-1'] }]);
    expect(messenger.sent).toEqual([{ kind: 'text', text: '↩️ Listo, borré el movimiento.' }]);
    expect((await links.conversationOf(USER))?.lastRecorded).toEqual([]);
  });

  it('«deshacer» with nothing recent says so', async () => {
    const { useCase, ledger, messenger } = await setupHandleIncomingMessage();

    await useCase.execute(text('deshacer'));

    expect(ledger.removeRequests).toEqual([]);
    expect(messenger.sent).toEqual([{ kind: 'text', text: es('nothingToUndo') }]);
  });

  it('«cancelar» discards every pending draft', async () => {
    const { useCase, links, messenger } = await setupHandleIncomingMessage({
      conversation: { drafts: [draft({ description: 'Taxi' }), draft({ description: 'Bus' })], lastRecorded: [], history: [] },
    });

    await useCase.execute(text('¡Cancelar!'));

    expect((await links.conversationOf(USER))?.drafts).toEqual([]);
    expect(messenger.sent).toEqual([{ kind: 'text', text: 'Ok, lo dejé sin registrar.' }]);
  });

  it('the cancel button discards the pending draft', async () => {
    const { useCase, links, messenger } = await setupHandleIncomingMessage({ aiOutputs: [aiRecords({ description: 'Taxi' })] });

    await useCase.execute(text('taxi'));
    await useCase.execute(choice('cancel'));

    expect((await links.conversationOf(USER))?.drafts).toEqual([]);
    expect(messenger.sent.at(-1)).toEqual({ kind: 'text', text: es('cancelled') });
  });

  it('runs cancel, undo and help when the AI recognizes them in free text', async () => {
    const { useCase, messenger } = await setupHandleIncomingMessage({ aiOutputs: [aiSays({ intent: 'help' })] });

    await useCase.execute(text('qué sabes hacer?'));

    expect(messenger.sent).toEqual([{ kind: 'text', text: es('help') }]);
  });

  it('summarizes the current month when the AI gives no valid period', async () => {
    const { useCase, ledger, messenger } = await setupHandleIncomingMessage({
      aiOutputs: [aiSays({ intent: 'summary', period: { from: 'ayer', to: null } })],
    });

    await useCase.execute(text('cuánto gasté?'));

    expect(ledger.summarizeRequests).toEqual([{ userId: USER, period: { from: '2026-10-01', to: TODAY } }]);
    expect(messenger.sent).toEqual([
      {
        kind: 'text',
        text: '📊 Del 1 oct. al 15 oct.\nGastos: S/ 120.00\nIngresos: S/ 1,500.00\n\nDonde más gastaste:\n• Comida: S/ 80.00\n• Transporte: S/ 40.00',
      },
    ]);
  });

  it('orders a reversed summary period and reports an empty one', async () => {
    const { useCase, ledger, messenger } = await setupHandleIncomingMessage({
      aiOutputs: [aiSays({ intent: 'summary', period: { from: '2026-10-10', to: '2026-10-05' } })],
    });
    ledger.summaryValue = { count: 0, expenseTotal: 0, incomeTotal: 0, byCategory: {} };

    await useCase.execute(text('cuánto gasté del 10 al 5?'));

    expect(ledger.summarizeRequests[0].period).toEqual({ from: '2026-10-05', to: '2026-10-10' });
    expect(messenger.sent).toEqual([{ kind: 'text', text: 'No tienes movimientos del 5 oct. al 10 oct..' }]);
  });

  it('trims free chat to 500 characters and records nothing', async () => {
    const { useCase, ledger, messenger } = await setupHandleIncomingMessage({
      aiOutputs: [aiSays({ intent: 'chat', reply: 'x'.repeat(900) })],
    });

    await useCase.execute(text('hola!'));

    expect(ledger.recorded).toEqual([]);
    expect(messenger.sent[0].text).toHaveLength(500);
  });
});

describe('HandleIncomingMessageUseCase · stored conversation', () => {
  it('stores the conversation in the shape apps/web stores, with both sides of the turn in the history', async () => {
    const { useCase, links } = await setupHandleIncomingMessage({ aiOutputs: [aiRecords({ type: 'expense', description: 'Taxi' })] });
    const before = Date.now();

    await useCase.execute(text('gasté en taxi'));

    const [saved] = links.savedConversations;
    expect(Object.keys(saved.conversation)).toEqual(['drafts', 'lastRecorded', 'history']);
    expect(saved.conversation).toEqual({
      drafts: [draft({ type: 'expense', description: 'Taxi' })],
      lastRecorded: [],
      history: [
        { from: 'user', text: 'gasté en taxi' },
        { from: 'bot', text: '¿Cuánto fue Taxi?' },
      ],
    });
    expect(saved.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 30 * 60_000);
  });

  it('continues a conversation apps/web left half way and passes its history to the AI', async () => {
    const writtenByAppsWeb = {
      drafts: [draft({ type: 'expense', description: 'Taxi' })],
      lastRecorded: ['previous-movement'],
      history: [
        { from: 'user' as const, text: 'gasté en taxi' },
        { from: 'bot' as const, text: '¿Cuánto fue Taxi?' },
      ],
    };
    const { useCase, ledger, generator } = await setupHandleIncomingMessage({
      conversation: writtenByAppsWeb,
      aiOutputs: [aiSays({ intent: 'answer', movements: [draft({ amount: 18 })] })],
    });

    await useCase.execute(text('fueron como dieciocho soles'));

    expect(generator?.requests[0].prompt).toContain('Usuario: gasté en taxi\nAsistente: ¿Cuánto fue Taxi?');
    expect(generator?.requests[0].prompt).toContain(JSON.stringify(writtenByAppsWeb.drafts[0]));
    expect(ledger.recorded).toEqual([]);
  });

  it('keeps only the last 6 turns', async () => {
    const history = Array.from({ length: 6 }, (_, index) => ({ from: 'user' as const, text: `m${index}` }));
    const { useCase, links } = await setupHandleIncomingMessage({ conversation: { drafts: [], lastRecorded: [], history } });

    await useCase.execute(text('ayuda'));

    expect((await links.conversationOf(USER))?.history.map((turn) => turn.text)).toEqual(['m2', 'm3', 'm4', 'm5', 'ayuda', es('help').slice(0, 300)]);
  });
});
