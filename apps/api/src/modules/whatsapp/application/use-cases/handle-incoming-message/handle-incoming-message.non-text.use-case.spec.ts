import { describe, expect, it } from 'vitest';

import { generateMovementId } from '../../../domain/whatsapp-ledger/movement-id';
import type { WhatsappMedia } from '../../../domain/whatsapp-messenger';
import { setupHandleIncomingMessage, type HandleIncomingMessageSetupOptions } from './handle-incoming-message.fakes';

const USER = 'user-1';
const PHONE = '51987654321';
const CATEGORIES = [
  { id: 'food', name: 'Comida' },
  { id: 'transport', name: 'Transporte' },
];

const VOICE_NOTE: WhatsappMedia = { data: new Uint8Array([1, 2, 3]), mediaType: 'audio/ogg' };
const RECEIPT_PHOTO: WhatsappMedia = { data: new Uint8Array([4, 5, 6]), mediaType: 'image/jpeg' };

const REPLIES = {
  unsupported: 'For now I understand text, voice notes and receipt photos.',
  audioFailed: "I couldn't listen to the audio. Could you type it?",
  imageFailed: "I couldn't read the image. Could you type the amount and what it was?",
  notReceipt: "I couldn't find a payment in that image. Could you type the amount and what it was?",
  busy: "I'm getting a lot of messages. Try again in a minute.",
  nothingPending: 'Nothing pending. Send me an expense, for example: *lunch 25*',
  cancelled: "Ok, I didn't log it.",
  nothingToUndo: "There's nothing recent to undo.",
  undoneOne: '↩️ Done, deleted the entry.',
  undoneTwo: '↩️ Done, deleted 2 entries.',
  notLinked: 'This number is not linked to any account yet. Open the app and generate a linking code.',
  notUnderstood: 'I didn\'t understand that. Please include an amount, like "lunch 25".',
};

const recordInterpretation = (overrides: Record<string, unknown> = {}) => ({
  intent: 'record',
  type: 'expense',
  amount: 18,
  categoryId: 'transport',
  description: 'Taxi',
  reply: null,
  ...overrides,
});

const receiptExtraction = (overrides: Record<string, unknown> = {}) => ({
  isReceipt: true,
  amount: 42.5,
  currency: 'PEN',
  date: '2026-12-06',
  summary: 'Boleta de Tottus',
  description: 'Tottus',
  categoryId: 'food',
  type: 'expense',
  ...overrides,
});

async function linkedSetup(options: HandleIncomingMessageSetupOptions = {}) {
  const context = setupHandleIncomingMessage({ categories: CATEGORIES, ...options });
  await context.links.link(USER, PHONE);
  return context;
}

const audio = (id: string, mediaId = 'media-audio') => ({ id, phone: PHONE, kind: 'audio' as const, mediaId });
const image = (id: string, mediaId = 'media-image') => ({ id, phone: PHONE, kind: 'image' as const, mediaId, caption: null });
const choice = (id: string, choiceId: string) => ({ id, phone: PHONE, kind: 'choice' as const, choiceId });
const text = (id: string, body: string) => ({ id, phone: PHONE, kind: 'text' as const, text: body });

describe('HandleIncomingMessageUseCase · voice notes', () => {
  it('downloads the voice note, interprets it with the audio attached and records the movement like a text message', async () => {
    const { useCase, ledger, messenger, generator } = await linkedSetup({ aiOutputs: [recordInterpretation()] });
    messenger.media.set('media-audio', VOICE_NOTE);

    const outcome = await useCase.execute(audio('wamid.voice'));

    expect(outcome).toBe('recorded');
    expect(messenger.downloadedMediaIds).toEqual(['media-audio']);
    expect(generator?.requests).toHaveLength(1);
    expect(generator?.requests[0]).toMatchObject({ operation: 'whatsapp.interpret_message', file: VOICE_NOTE, timeoutMs: 20_000 });
    expect(generator?.requests[0].prompt).toContain('voice note');
    expect(ledger.recorded).toEqual([
      {
        userId: USER,
        movementId: generateMovementId('wamid.voice'),
        movement: { type: 'expense', amount: 18, categoryId: 'transport', description: 'Taxi' },
      },
    ]);
    expect(messenger.sent.at(-1)?.text).toContain('18');
  });

  it('asks for the missing category after a voice note and records it when the user answers by text', async () => {
    const { useCase, ledger, messenger } = await linkedSetup({ aiOutputs: [recordInterpretation({ categoryId: null })] });
    messenger.media.set('media-audio', VOICE_NOTE);

    expect(await useCase.execute(audio('wamid.voice'))).toBe('pending');
    expect(messenger.sent.at(-1)?.text).toContain('category');

    expect(await useCase.execute(text('wamid.answer', 'transporte'))).toBe('recorded');
    expect(ledger.recorded.map((entry) => entry.movement)).toEqual([
      { type: 'expense', amount: 18, categoryId: 'transport', description: 'Taxi' },
    ]);
  });

  it('relays the AI reply when the voice note is small talk', async () => {
    const { useCase, ledger, messenger } = await linkedSetup({
      aiOutputs: [{ intent: 'chat', type: null, amount: null, categoryId: null, description: null, reply: 'Hi there!' }],
    });
    messenger.media.set('media-audio', VOICE_NOTE);

    expect(await useCase.execute(audio('wamid.voice'))).toBe('chat');
    expect(ledger.recorded).toHaveLength(0);
    expect(messenger.sent).toEqual([{ phone: PHONE, text: 'Hi there!' }]);
  });

  it('answers that it could not listen to the audio when the download fails, without calling the AI', async () => {
    const { useCase, messenger, generator } = await linkedSetup();

    expect(await useCase.execute(audio('wamid.voice'))).toBe('audio_failed');
    expect(generator?.calls).toBe(0);
    expect(messenger.sent).toEqual([{ phone: PHONE, text: REPLIES.audioFailed }]);
  });

  it('answers that it could not listen to the audio when it is empty or larger than 5 MB, without calling the AI', async () => {
    const { useCase, messenger, generator } = await linkedSetup();
    messenger.media.set('empty', { data: new Uint8Array(0), mediaType: 'audio/ogg' });
    messenger.media.set('huge', { data: new Uint8Array(5_000_001), mediaType: 'audio/ogg' });

    expect(await useCase.execute(audio('wamid.empty', 'empty'))).toBe('audio_failed');
    expect(await useCase.execute(audio('wamid.huge', 'huge'))).toBe('audio_failed');
    expect(generator?.calls).toBe(0);
    expect(messenger.sent.map((reply) => reply.text)).toEqual([REPLIES.audioFailed, REPLIES.audioFailed]);
  });

  it('answers that it could not listen to the audio when the AI fails or is not configured, with no text fallback', async () => {
    const failing = await linkedSetup({ aiShouldFail: true });
    failing.messenger.media.set('media-audio', VOICE_NOTE);
    const unconfigured = await linkedSetup({ aiConfigured: false });
    unconfigured.messenger.media.set('media-audio', VOICE_NOTE);

    expect(await failing.useCase.execute(audio('wamid.voice'))).toBe('audio_failed');
    expect(await unconfigured.useCase.execute(audio('wamid.voice'))).toBe('audio_failed');
    expect(failing.ledger.recorded).toHaveLength(0);
    expect(failing.messenger.sent).toEqual([{ phone: PHONE, text: REPLIES.audioFailed }]);
    expect(unconfigured.messenger.sent).toEqual([{ phone: PHONE, text: REPLIES.audioFailed }]);
  });

  it('answers that it is busy when the user exhausted the AI quota, without calling the AI', async () => {
    const { useCase, messenger, generator } = await linkedSetup({ aiQuotaAllows: false, aiOutputs: [recordInterpretation()] });
    messenger.media.set('media-audio', VOICE_NOTE);

    expect(await useCase.execute(audio('wamid.voice'))).toBe('busy');
    expect(generator?.calls).toBe(0);
    expect(messenger.sent).toEqual([{ phone: PHONE, text: REPLIES.busy }]);
  });

  it('processes a redelivered voice note only once', async () => {
    const { useCase, ledger, messenger } = await linkedSetup({ aiOutputs: [recordInterpretation(), recordInterpretation()] });
    messenger.media.set('media-audio', VOICE_NOTE);

    expect(await useCase.execute(audio('wamid.voice'))).toBe('recorded');
    expect(await useCase.execute(audio('wamid.voice'))).toBe('duplicate');
    expect(messenger.downloadedMediaIds).toHaveLength(1);
    expect(ledger.recorded).toHaveLength(1);
  });
});

describe('HandleIncomingMessageUseCase · receipt photos', () => {
  it('reads the receipt with the photo attached and records the movement it proposes', async () => {
    const { useCase, ledger, messenger, generator } = await linkedSetup({ aiOutputs: [receiptExtraction()] });
    messenger.media.set('media-image', RECEIPT_PHOTO);

    const outcome = await useCase.execute(image('wamid.photo'));

    expect(outcome).toBe('recorded');
    expect(generator?.requests[0]).toMatchObject({ operation: 'transaction.scan_receipt', file: RECEIPT_PHOTO, timeoutMs: 30_000 });
    expect(generator?.requests[0].prompt).toContain('- food: Comida');
    expect(ledger.recorded).toEqual([
      {
        userId: USER,
        movementId: generateMovementId('wamid.photo'),
        movement: { type: 'expense', amount: 42.5, categoryId: 'food', description: 'Tottus' },
      },
    ]);
  });

  it('uses the receipt summary when it has no description and ignores a category id the AI invented, asking for one', async () => {
    const { useCase, ledger, messenger } = await linkedSetup({
      aiOutputs: [receiptExtraction({ description: '', categoryId: 'invented', type: 'income' })],
    });
    messenger.media.set('media-image', RECEIPT_PHOTO);

    expect(await useCase.execute(image('wamid.photo'))).toBe('pending');
    expect(messenger.sent.at(-1)?.text).toContain('category');

    expect(await useCase.execute(text('wamid.answer', 'comida'))).toBe('recorded');
    expect(ledger.recorded.map((entry) => entry.movement)).toEqual([
      { type: 'income', amount: 42.5, categoryId: 'food', description: 'Boleta de Tottus' },
    ]);
  });

  it('replaces a pending draft with the movement read from the receipt', async () => {
    const { useCase, ledger, messenger } = await linkedSetup({
      aiOutputs: [recordInterpretation({ amount: null, categoryId: null, description: 'Cine' }), receiptExtraction()],
    });
    messenger.media.set('media-image', RECEIPT_PHOTO);

    expect(await useCase.execute(text('wamid.draft', 'cine'))).toBe('pending');
    expect(await useCase.execute(image('wamid.photo'))).toBe('recorded');
    expect(ledger.recorded.map((entry) => entry.movement)).toEqual([
      { type: 'expense', amount: 42.5, categoryId: 'food', description: 'Tottus' },
    ]);
  });

  it('answers that it found no payment when the image is not a receipt or has no readable amount', async () => {
    const { useCase, ledger, messenger } = await linkedSetup({
      aiOutputs: [receiptExtraction({ isReceipt: false, amount: null }), receiptExtraction({ amount: null })],
    });
    messenger.media.set('media-image', RECEIPT_PHOTO);

    expect(await useCase.execute(image('wamid.selfie'))).toBe('not_receipt');
    expect(await useCase.execute(image('wamid.blurry'))).toBe('not_receipt');
    expect(ledger.recorded).toHaveLength(0);
    expect(messenger.sent.map((reply) => reply.text)).toEqual([REPLIES.notReceipt, REPLIES.notReceipt]);
  });

  it('answers that it could not read the image when the download fails, the format is unsupported, it is too large or the AI fails', async () => {
    const downloadFails = await linkedSetup();
    const unsupportedFormat = await linkedSetup();
    unsupportedFormat.messenger.media.set('media-image', { data: new Uint8Array([1]), mediaType: 'image/gif' });
    const tooLarge = await linkedSetup();
    tooLarge.messenger.media.set('media-image', { data: new Uint8Array(900_001), mediaType: 'image/png' });
    const aiFails = await linkedSetup({ aiShouldFail: true });
    aiFails.messenger.media.set('media-image', RECEIPT_PHOTO);

    for (const context of [downloadFails, unsupportedFormat, tooLarge, aiFails]) {
      expect(await context.useCase.execute(image('wamid.photo'))).toBe('image_failed');
      expect(context.messenger.sent).toEqual([{ phone: PHONE, text: REPLIES.imageFailed }]);
      expect(context.ledger.recorded).toHaveLength(0);
    }
    expect(unsupportedFormat.generator?.calls).toBe(0);
    expect(tooLarge.generator?.calls).toBe(0);
  });

  it('answers that it is busy when the user exhausted the AI quota', async () => {
    const { useCase, messenger, generator } = await linkedSetup({ aiQuotaAllows: false });
    messenger.media.set('media-image', RECEIPT_PHOTO);

    expect(await useCase.execute(image('wamid.photo'))).toBe('busy');
    expect(generator?.calls).toBe(0);
    expect(messenger.sent).toEqual([{ phone: PHONE, text: REPLIES.busy }]);
  });
});

describe('HandleIncomingMessageUseCase · button and list choices', () => {
  it('fills the pending category from a list choice and records the movement', async () => {
    const { useCase, ledger } = await linkedSetup({ aiOutputs: [recordInterpretation({ categoryId: null })] });

    expect(await useCase.execute(text('wamid.draft', 'taxi 18'))).toBe('pending');
    expect(await useCase.execute(choice('wamid.choice', 'cat:transport'))).toBe('recorded');
    expect(ledger.recorded).toEqual([
      {
        userId: USER,
        movementId: generateMovementId('wamid.choice'),
        movement: { type: 'expense', amount: 18, categoryId: 'transport', description: 'Taxi' },
      },
    ]);
  });

  it('keeps asking for the category when the chosen category does not belong to the user', async () => {
    const { useCase, ledger, messenger } = await linkedSetup({ aiOutputs: [recordInterpretation({ categoryId: null })] });

    await useCase.execute(text('wamid.draft', 'taxi 18'));
    expect(await useCase.execute(choice('wamid.choice', 'cat:someone-elses'))).toBe('pending');
    expect(ledger.recorded).toHaveLength(0);
    expect(messenger.sent.at(-1)?.text).toContain('category');
  });

  it('answers there is nothing pending for a category choice without a draft', async () => {
    const { useCase, ledger, messenger } = await linkedSetup();

    expect(await useCase.execute(choice('wamid.choice', 'cat:food'))).toBe('nothing_pending');
    expect(ledger.recorded).toHaveLength(0);
    expect(messenger.sent).toEqual([{ phone: PHONE, text: REPLIES.nothingPending }]);
  });

  it('discards the pending draft on the cancel choice', async () => {
    const { useCase, links, messenger } = await linkedSetup({ aiOutputs: [recordInterpretation({ amount: null })] });

    await useCase.execute(text('wamid.draft', 'taxi'));
    expect(await useCase.execute(choice('wamid.cancel', 'cancel'))).toBe('cancelled');

    expect(messenger.sent.at(-1)?.text).toBe(REPLIES.cancelled);
    expect((await links.findByUserId(USER))?.conversation?.pending).toBeNull();
  });

  it('answers there is nothing pending for the cancel choice without a draft', async () => {
    const { useCase, messenger } = await linkedSetup();

    expect(await useCase.execute(choice('wamid.cancel', 'cancel'))).toBe('nothing_pending');
    expect(messenger.sent).toEqual([{ phone: PHONE, text: REPLIES.nothingPending }]);
  });

  it('deletes the movements named by the undo choice and confirms how many were deleted', async () => {
    const single = await linkedSetup({ removableMovementIds: ['tx-1'] });
    const several = await linkedSetup({ removableMovementIds: ['tx-1', 'tx-2'] });

    expect(await single.useCase.execute(choice('wamid.undo', 'undo:tx-1'))).toBe('undone');
    expect(await several.useCase.execute(choice('wamid.undo', 'undo:tx-1,tx-2'))).toBe('undone');

    expect(single.ledger.removeRequests).toEqual([{ userId: USER, movementIds: ['tx-1'] }]);
    expect(several.ledger.removeRequests).toEqual([{ userId: USER, movementIds: ['tx-1', 'tx-2'] }]);
    expect(single.messenger.sent).toEqual([{ phone: PHONE, text: REPLIES.undoneOne }]);
    expect(several.messenger.sent).toEqual([{ phone: PHONE, text: REPLIES.undoneTwo }]);
  });

  it('forgets the last recorded movement once it is undone', async () => {
    const recordedId = generateMovementId('wamid.record');
    const { useCase, links } = await linkedSetup({ aiOutputs: [recordInterpretation()], removableMovementIds: [recordedId] });

    await useCase.execute(text('wamid.record', 'taxi 18'));
    expect((await links.findByUserId(USER))?.conversation?.lastRecordedId).toBe(recordedId);

    expect(await useCase.execute(choice('wamid.undo', `undo:${recordedId}`))).toBe('undone');
    expect((await links.findByUserId(USER))?.conversation?.lastRecordedId).toBeNull();
  });

  it('answers there is nothing to undo when none of the movements could be deleted', async () => {
    const { useCase, messenger } = await linkedSetup();

    expect(await useCase.execute(choice('wamid.undo', 'undo:already-gone'))).toBe('nothing_to_undo');
    expect(messenger.sent).toEqual([{ phone: PHONE, text: REPLIES.nothingToUndo }]);
  });

  it('answers it did not understand a choice it does not know', async () => {
    const { useCase, ledger, messenger } = await linkedSetup();

    expect(await useCase.execute(choice('wamid.choice', 'something-else'))).toBe('not_understood');
    expect(await useCase.execute(choice('wamid.empty-undo', 'undo:'))).toBe('not_understood');
    expect(ledger.removeRequests).toHaveLength(0);
    expect(messenger.sent.map((reply) => reply.text)).toEqual([REPLIES.notUnderstood, REPLIES.notUnderstood]);
  });
});

describe('HandleIncomingMessageUseCase · other message types', () => {
  it('tells a linked user which message types it understands', async () => {
    const { useCase, messenger } = await linkedSetup();

    expect(await useCase.execute({ id: 'wamid.sticker', phone: PHONE, kind: 'unsupported' })).toBe('unsupported');
    expect(messenger.sent).toEqual([{ phone: PHONE, text: REPLIES.unsupported }]);
  });

  it('answers any message type from an unknown number with the linking prompt', async () => {
    const { useCase, messenger, generator } = setupHandleIncomingMessage({ categories: CATEGORIES });
    messenger.media.set('media-audio', VOICE_NOTE);

    expect(await useCase.execute(audio('wamid.voice'))).toBe('not_linked');
    expect(await useCase.execute(choice('wamid.choice', 'cancel'))).toBe('not_linked');
    expect(messenger.downloadedMediaIds).toHaveLength(0);
    expect(generator?.calls).toBe(0);
    expect(messenger.sent.map((reply) => reply.text)).toEqual([REPLIES.notLinked, REPLIES.notLinked]);
  });
});
