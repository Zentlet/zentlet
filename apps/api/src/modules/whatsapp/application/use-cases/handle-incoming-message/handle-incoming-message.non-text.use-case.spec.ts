import { describe, expect, it } from 'vitest';

import { generateMovementId } from '../../../domain/whatsapp-ledger/movement-id';
import type { MovementDraft } from '../../../domain/whatsapp-link/whatsapp-link';
import type { WhatsappMedia } from '../../../domain/whatsapp-messenger';
import { translatorFor } from '../../replies/whatsapp-texts';
import { PHONE, setupHandleIncomingMessage, TODAY, USER, type HandleIncomingMessageSetupOptions } from './handle-incoming-message.fakes';
import type { HandleIncomingMessageInput } from './handle-incoming-message.input';

const es = translatorFor('es');

const VOICE_NOTE: WhatsappMedia = { data: new Uint8Array([1, 2, 3]), mediaType: 'audio/ogg' };
const RECEIPT_PHOTO: WhatsappMedia = { data: new Uint8Array([4, 5, 6]), mediaType: 'image/jpeg' };

const draft = (fields: Partial<MovementDraft>): MovementDraft => ({
  type: null,
  amount: null,
  categoryId: null,
  description: null,
  date: null,
  ...fields,
});

const aiRecords = (...movements: Partial<MovementDraft>[]) => ({
  intent: 'record',
  movements: movements.map(draft),
  period: null,
  reply: null,
});

const receiptExtraction = (overrides: Record<string, unknown> = {}) => ({
  isReceipt: true,
  amount: 42.5,
  currency: 'PEN',
  date: '2026-10-12',
  summary: 'Boleta de Tottus',
  description: 'Tottus',
  categoryId: 'food',
  type: 'expense',
  ...overrides,
});

let messageCounter = 0;
const nextId = () => `wamid.media.${++messageCounter}`;
const audio = (mediaId = 'media-audio'): HandleIncomingMessageInput => ({ id: nextId(), phone: PHONE, kind: 'audio', mediaId });
const image = (mediaId = 'media-image', caption: string | null = null): HandleIncomingMessageInput => ({
  id: nextId(),
  phone: PHONE,
  kind: 'image',
  mediaId,
  caption,
});
const choice = (choiceId: string): HandleIncomingMessageInput => ({ id: nextId(), phone: PHONE, kind: 'choice', choiceId });
const text = (body: string): HandleIncomingMessageInput => ({ id: nextId(), phone: PHONE, kind: 'text', text: body });

async function withMedia(options: HandleIncomingMessageSetupOptions = {}) {
  const context = await setupHandleIncomingMessage(options);
  context.messenger.media.set('media-audio', VOICE_NOTE);
  context.messenger.media.set('media-image', RECEIPT_PHOTO);
  return context;
}

describe('HandleIncomingMessageUseCase · voice notes', () => {
  it('interprets the voice note with the audio attached and records the movement like a text message', async () => {
    const { useCase, ledger, messenger, generator } = await withMedia({
      aiOutputs: [aiRecords({ type: 'expense', amount: 18, categoryId: 'transport', description: 'Taxi' })],
    });
    const message = audio();

    await useCase.execute(message);

    expect(messenger.downloadedMediaIds).toEqual(['media-audio']);
    expect(generator?.requests[0]).toMatchObject({ operation: 'whatsapp.interpret_message', file: VOICE_NOTE, timeoutMs: 20_000 });
    expect(generator?.requests[0].prompt).toContain('El mensaje es la nota de voz adjunta');
    expect(ledger.recorded).toEqual([
      {
        userId: USER,
        movementId: generateMovementId(message.id, 0),
        movement: { type: 'expense', amount: 18, categoryId: 'transport', description: 'Taxi', date: TODAY },
      },
    ]);
    expect(messenger.sent[0]).toMatchObject({ kind: 'buttons', text: '✅ Gasto de S/ 18.00 · Transporte · hoy' });
  });

  it('asks for the missing category after a voice note and records it when the user answers by text', async () => {
    const { useCase, ledger, messenger, generator } = await withMedia({
      aiOutputs: [aiRecords({ type: 'expense', amount: 18, description: 'Taxi' })],
    });

    await useCase.execute(audio());
    expect(messenger.sent.at(-1)).toMatchObject({ kind: 'list' });

    await useCase.execute(text('transporte'));
    expect(generator?.calls).toBe(1);
    expect(ledger.recorded[0].movement).toMatchObject({ amount: 18, categoryId: 'transport', description: 'Taxi' });
  });

  it('relays the AI reply when the voice note is small talk', async () => {
    const { useCase, ledger, messenger } = await withMedia({
      aiOutputs: [{ intent: 'chat', movements: [], period: null, reply: '¡Hola! Cuéntame un gasto.' }],
    });

    await useCase.execute(audio());

    expect(ledger.recorded).toEqual([]);
    expect(messenger.sent).toEqual([{ kind: 'text', text: '¡Hola! Cuéntame un gasto.' }]);
  });

  it('answers that it could not listen when the download fails, without calling the AI', async () => {
    const { useCase, messenger, generator } = await withMedia();

    await useCase.execute(audio('missing-media'));

    expect(messenger.sent).toEqual([{ kind: 'text', text: 'No pude escuchar el audio. ¿Me lo escribes?' }]);
    expect(generator?.calls).toBe(0);
  });

  it('answers that it could not listen when the audio is empty or larger than 5 MB, without calling the AI', async () => {
    const { useCase, messenger, generator } = await withMedia();
    messenger.media.set('empty', { data: new Uint8Array(), mediaType: 'audio/ogg' });
    messenger.media.set('huge', { data: new Uint8Array(5_000_001), mediaType: 'audio/ogg' });

    await useCase.execute(audio('empty'));
    await useCase.execute(audio('huge'));

    expect(messenger.sent).toEqual([
      { kind: 'text', text: es('audioFailed') },
      { kind: 'text', text: es('audioFailed') },
    ]);
    expect(generator?.calls).toBe(0);
  });

  it('answers that it could not listen when the AI fails or is not configured, with no text fallback', async () => {
    const failing = await withMedia({ aiShouldFail: true });
    await failing.useCase.execute(audio());
    expect(failing.messenger.sent).toEqual([{ kind: 'text', text: es('audioFailed') }]);

    const unconfigured = await withMedia({ aiConfigured: false });
    await unconfigured.useCase.execute(audio());
    expect(unconfigured.messenger.sent).toEqual([{ kind: 'text', text: es('audioFailed') }]);
    expect(unconfigured.ledger.recorded).toEqual([]);
  });

  it('answers that it is busy when the user exhausted the AI quota, without calling the AI', async () => {
    const { useCase, messenger, rateLimit, generator } = await withMedia({ aiOutputs: [aiRecords({ amount: 18 })] });
    rateLimit.exhaust(`ai:${USER}`);

    await useCase.execute(audio());

    expect(messenger.sent).toEqual([{ kind: 'text', text: es('busy') }]);
    expect(generator?.calls).toBe(0);
  });

  it('processes a redelivered voice note only once', async () => {
    const { useCase, ledger } = await withMedia({
      aiOutputs: [aiRecords({ type: 'expense', amount: 18, categoryId: 'transport' })],
    });
    const message = audio();

    expect(await useCase.execute(message)).toBe('handled');
    expect(await useCase.execute(message)).toBe('duplicate');
    expect(ledger.recorded).toHaveLength(1);
  });

  it('stores the voice note in the history the way apps/web does', async () => {
    const { useCase, links } = await withMedia({ aiShouldFail: true });

    await useCase.execute(audio());

    expect((await links.conversationOf(USER))?.history).toEqual([
      { from: 'user', text: '[audio]' },
      { from: 'bot', text: es('audioFailed') },
    ]);
  });
});

describe('HandleIncomingMessageUseCase · receipt photos', () => {
  it('reads the receipt with the photo and the user local date, and records it on the receipt date', async () => {
    const { useCase, ledger, messenger, generator } = await withMedia({ aiOutputs: [receiptExtraction()] });
    const message = image();

    await useCase.execute(message);

    expect(generator?.requests[0]).toMatchObject({ operation: 'transaction.scan_receipt', file: RECEIPT_PHOTO, timeoutMs: 30_000 });
    expect(generator?.requests[0].prompt).toContain(`Hoy es ${TODAY}.`);
    expect(ledger.recorded).toEqual([
      {
        userId: USER,
        movementId: generateMovementId(message.id, 0),
        movement: { type: 'expense', amount: 42.5, categoryId: 'food', description: 'Tottus', date: '2026-10-12' },
      },
    ]);
    expect(messenger.sent[0]).toMatchObject({ kind: 'buttons', text: '✅ Gasto de S/ 42.50 · Comida · 12 oct.' });
  });

  it('uses the receipt summary when it has no description and ignores a category id the AI invented, asking for one', async () => {
    const { useCase, ledger, messenger, links } = await withMedia({
      aiOutputs: [receiptExtraction({ description: '', categoryId: 'made-up' })],
    });

    await useCase.execute(image());

    expect(ledger.recorded).toEqual([]);
    expect(messenger.sent[0]).toMatchObject({ kind: 'list', text: '¿En qué categoría pongo Boleta de Tottus (S/ 42.50)?' });
    expect((await links.conversationOf(USER))?.drafts).toEqual([
      draft({ type: 'expense', amount: 42.5, description: 'Boleta de Tottus', date: '2026-10-12' }),
    ]);
  });

  it('replaces the pending drafts with the movement read from the receipt', async () => {
    const { useCase, links } = await withMedia({
      conversation: { drafts: [draft({ description: 'Taxi' })], lastRecorded: [], history: [] },
      aiOutputs: [receiptExtraction({ categoryId: null })],
    });

    await useCase.execute(image());

    expect((await links.conversationOf(USER))?.drafts).toEqual([
      draft({ type: 'expense', amount: 42.5, description: 'Tottus', date: '2026-10-12' }),
    ]);
  });

  it('answers that it found no payment when the image is not a receipt or has no readable amount', async () => {
    const { useCase, messenger, ledger } = await withMedia({
      aiOutputs: [receiptExtraction({ isReceipt: false, amount: null }), receiptExtraction({ amount: null })],
    });

    await useCase.execute(image());
    await useCase.execute(image());

    expect(messenger.sent).toEqual([
      { kind: 'text', text: 'No encontré un pago en esa imagen. ¿Me escribes el monto y el detalle?' },
      { kind: 'text', text: es('notReceipt') },
    ]);
    expect(ledger.recorded).toEqual([]);
  });

  it('answers that it could not read the image when the download fails, the format is unsupported, it is too large or the AI fails', async () => {
    const { useCase, messenger } = await withMedia({ aiShouldFail: true });
    messenger.media.set('gif', { data: new Uint8Array([1]), mediaType: 'image/gif' });
    messenger.media.set('huge', { data: new Uint8Array(900_001), mediaType: 'image/jpeg' });

    await useCase.execute(image('missing-media'));
    await useCase.execute(image('gif'));
    await useCase.execute(image('huge'));
    await useCase.execute(image());

    expect(messenger.sent).toEqual(Array.from({ length: 4 }, () => ({ kind: 'text', text: es('imageFailed') })));
  });

  it('answers that it is busy when the user exhausted the AI quota', async () => {
    const { useCase, messenger, rateLimit, generator } = await withMedia({ aiOutputs: [receiptExtraction()] });
    rateLimit.exhaust(`ai:${USER}`);

    await useCase.execute(image());

    expect(messenger.sent).toEqual([{ kind: 'text', text: es('busy') }]);
    expect(generator?.calls).toBe(0);
  });

  it('stores the photo caption in the history the way apps/web does', async () => {
    const { useCase, links } = await withMedia({ aiShouldFail: true });

    await useCase.execute(image('media-image', 'mi boleta'));

    expect((await links.conversationOf(USER))?.history[0]).toEqual({ from: 'user', text: '[imagen] mi boleta' });
  });
});

describe('HandleIncomingMessageUseCase · button and list choices', () => {
  const pendingTaxi = { drafts: [draft({ type: 'expense', amount: 18, description: 'Taxi' })], lastRecorded: [], history: [] };

  it('fills the pending category from a list choice and records the movement', async () => {
    const { useCase, ledger } = await withMedia({ conversation: pendingTaxi });
    const message = choice('cat:transport');

    await useCase.execute(message);

    expect(ledger.recorded).toEqual([
      {
        userId: USER,
        movementId: generateMovementId(message.id, 0),
        movement: { type: 'expense', amount: 18, categoryId: 'transport', description: 'Taxi', date: TODAY },
      },
    ]);
  });

  it('keeps asking for the category when the chosen category does not belong to the user', async () => {
    const { useCase, ledger, messenger } = await withMedia({ conversation: pendingTaxi });

    await useCase.execute(choice('cat:someone-elses'));

    expect(ledger.recorded).toEqual([]);
    expect(messenger.sent).toEqual([expect.objectContaining({ kind: 'list' })]);
  });

  it('answers there is nothing pending for a category or cancel choice without a draft', async () => {
    const { useCase, messenger } = await withMedia();

    await useCase.execute(choice('cat:food'));
    await useCase.execute(choice('cancel'));

    expect(messenger.sent).toEqual([
      { kind: 'text', text: 'No tengo nada pendiente. Escríbeme un gasto, por ejemplo: *almuerzo 25*' },
      { kind: 'text', text: es('nothingPending') },
    ]);
  });

  it('forgets the movements once they are undone and keeps the rest of the last recorded', async () => {
    const { useCase, links, messenger } = await withMedia({
      conversation: { drafts: [], lastRecorded: ['tx-1', 'tx-2'], history: [] },
    });

    await useCase.execute(choice('undo:tx-1'));

    expect(messenger.sent).toEqual([{ kind: 'text', text: '↩️ Listo, borré el movimiento.' }]);
    expect((await links.conversationOf(USER))?.lastRecorded).toEqual(['tx-2']);
  });

  it('answers there is nothing to undo when none of the movements could be deleted', async () => {
    const { useCase, ledger, messenger } = await withMedia();
    ledger.removableMovementIds = new Set();

    await useCase.execute(choice('undo:tx-1'));

    expect(messenger.sent).toEqual([{ kind: 'text', text: "No hay nada reciente que deshacer." }]);
  });

  it('answers it did not understand a choice it does not know', async () => {
    const { useCase, messenger } = await withMedia();

    await useCase.execute(choice('something-else'));
    await useCase.execute(choice('undo:'));

    expect(messenger.sent).toEqual([
      { kind: 'text', text: es('notUnderstood') },
      { kind: 'text', text: es('notUnderstood') },
    ]);
  });
});

describe('HandleIncomingMessageUseCase · other message types', () => {
  it('tells a linked user which message types it understands', async () => {
    const { useCase, messenger } = await withMedia();

    await useCase.execute({ id: nextId(), phone: PHONE, kind: 'unsupported' });

    expect(messenger.sent).toEqual([{ kind: 'text', text: 'Por ahora entiendo textos, notas de voz y fotos de boletas.' }]);
  });

  it('answers any message type from an unknown number with the linking prompt', async () => {
    const { useCase, messenger, generator } = await withMedia({ linked: false });

    expect(await useCase.execute(audio())).toBe('stranger');
    expect(await useCase.execute(image())).toBe('stranger');

    expect(messenger.sent.map((reply) => reply.text.startsWith('Hola 👋 Soy el asistente de Zentlet.'))).toEqual([true, true]);
    expect(messenger.downloadedMediaIds).toEqual([]);
    expect(generator?.calls).toBe(0);
  });
});
