import { Injectable } from '@nestjs/common';

import { AiQuota } from '../../../../shared/infrastructure/ai/ai-quota';
import { AiService } from '../../../../shared/infrastructure/ai/ai.service';
import type { WhatsappCategory } from '../../domain/whatsapp-ledger/whatsapp-ledger';
import type { MovementDraft } from '../../domain/whatsapp-link/whatsapp-link';
import type { WhatsappMedia } from '../../domain/whatsapp-messenger';
import { buildReceiptReadingPrompt } from './receipt-reading.prompt';
import { receiptExtractionSchema, type ReceiptExtraction } from './receipt-reading.schema';
import { whatsappInterpretationSchema, type WhatsappInterpretationOutput } from './whatsapp-interpretation.schema';
import { buildMessagePrompt, type InterpretationRequest } from './whatsapp-message.prompt';

const MESSAGE_OPERATION = 'whatsapp.interpret_message';
const MESSAGE_TIMEOUT_MS = 20_000;
const VOICE_NOTE_MAX_BYTES = 5_000_000;

const RECEIPT_OPERATION = 'transaction.scan_receipt';
const RECEIPT_TIMEOUT_MS = 30_000;
const RECEIPT_IMAGE_MAX_BYTES = 900_000;
const RECEIPT_IMAGE_TYPES: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp']);
const RECEIPT_MAX_CATEGORIES = 200;
const RECEIPT_MAX_CATEGORY_ID_LENGTH = 64;
const RECEIPT_MAX_CATEGORY_NAME_LENGTH = 60;

export type InterpretationIntent = WhatsappInterpretationOutput['intent'];

export type InterpretedPeriod = {
  from?: string;
  to?: string;
};

export type Interpretation = {
  intent: InterpretationIntent;
  movements: MovementDraft[];
  period: InterpretedPeriod | null;
  reply: string | null;
};

export type InterpretationResult =
  | { status: 'interpreted'; interpretation: Interpretation }
  | { status: 'limited' }
  | { status: 'failed' };

export type ReceiptReading =
  | { status: 'read'; movement: MovementDraft }
  | { status: 'not_receipt' }
  | { status: 'limited' }
  | { status: 'failed' };

const hasUsableSize = (media: WhatsappMedia, maxBytes: number) =>
  media.data.byteLength > 0 && media.data.byteLength <= maxBytes;

const isReadableReceiptImage = (image: WhatsappMedia) =>
  hasUsableSize(image, RECEIPT_IMAGE_MAX_BYTES) && RECEIPT_IMAGE_TYPES.has(image.mediaType);

const fitsReceiptPrompt = (categories: WhatsappCategory[]) =>
  categories.length <= RECEIPT_MAX_CATEGORIES &&
  categories.every(
    ({ id, name }) => id.length >= 1 && id.length <= RECEIPT_MAX_CATEGORY_ID_LENGTH && name.length <= RECEIPT_MAX_CATEGORY_NAME_LENGTH,
  );

function toInterpretation(output: WhatsappInterpretationOutput): Interpretation {
  return {
    intent: output.intent,
    movements: output.movements,
    period: output.period ? { from: output.period.from ?? undefined, to: output.period.to ?? undefined } : null,
    reply: output.reply,
  };
}

function toMovementDraft(extraction: ReceiptExtraction): MovementDraft {
  return {
    type: extraction.type,
    amount: extraction.amount,
    categoryId: extraction.categoryId,
    description: extraction.description || extraction.summary || null,
    date: extraction.date,
  };
}

@Injectable()
export class WhatsappMessageInterpreter {
  constructor(
    private readonly ai: AiService,
    private readonly aiQuota: AiQuota,
  ) {}

  async interpret(userId: string, request: InterpretationRequest, voiceNote: WhatsappMedia | null): Promise<InterpretationResult> {
    if (voiceNote && !hasUsableSize(voiceNote, VOICE_NOTE_MAX_BYTES)) {
      return { status: 'failed' };
    }
    if (!(await this.aiQuota.allowCall(userId, MESSAGE_OPERATION))) {
      return { status: 'limited' };
    }

    try {
      const output = await this.ai.generateObject({
        operation: MESSAGE_OPERATION,
        prompt: buildMessagePrompt(request),
        schema: whatsappInterpretationSchema,
        file: voiceNote ?? undefined,
        timeoutMs: MESSAGE_TIMEOUT_MS,
      });
      return { status: 'interpreted', interpretation: toInterpretation(output) };
    } catch {
      return { status: 'failed' };
    }
  }

  async readReceipt(userId: string, image: WhatsappMedia, categories: WhatsappCategory[], today: string): Promise<ReceiptReading> {
    if (!isReadableReceiptImage(image) || !fitsReceiptPrompt(categories)) {
      return { status: 'failed' };
    }
    if (!(await this.aiQuota.allowCall(userId, RECEIPT_OPERATION))) {
      return { status: 'limited' };
    }

    let extraction: ReceiptExtraction;
    try {
      extraction = await this.ai.generateObject({
        operation: RECEIPT_OPERATION,
        prompt: buildReceiptReadingPrompt(categories, today),
        schema: receiptExtractionSchema,
        file: image,
        timeoutMs: RECEIPT_TIMEOUT_MS,
      });
    } catch {
      return { status: 'failed' };
    }

    if (!extraction.isReceipt && !extraction.amount) {
      return { status: 'not_receipt' };
    }
    return { status: 'read', movement: toMovementDraft(extraction) };
  }
}
