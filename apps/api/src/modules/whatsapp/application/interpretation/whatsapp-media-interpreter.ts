import { Injectable } from '@nestjs/common';

import { AiQuota } from '../../../../shared/infrastructure/ai/ai-quota';
import { AiService } from '../../../../shared/infrastructure/ai/ai.service';
import type { WhatsappCategory } from '../../domain/whatsapp-ledger/whatsapp-ledger';
import type { PendingMovement } from '../../domain/whatsapp-link/whatsapp-link';
import type { WhatsappMedia } from '../../domain/whatsapp-messenger';
import { buildReceiptReadingPrompt } from './receipt-reading.prompt';
import { receiptExtractionSchema, type ReceiptExtraction } from './receipt-reading.schema';
import { buildInterpretationPrompt } from './whatsapp-interpretation.prompt';
import { whatsappInterpretationSchema, type WhatsappInterpretation } from './whatsapp-interpretation.schema';

const VOICE_NOTE_OPERATION = 'whatsapp.interpret_message';
const VOICE_NOTE_TIMEOUT_MS = 20_000;
const VOICE_NOTE_MAX_BYTES = 5_000_000;

const RECEIPT_OPERATION = 'transaction.scan_receipt';
const RECEIPT_TIMEOUT_MS = 30_000;
const RECEIPT_IMAGE_MAX_BYTES = 900_000;
const RECEIPT_IMAGE_TYPES: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp']);

export type VoiceNoteRequest = {
  userId: string;
  voiceNote: WhatsappMedia;
  pending: PendingMovement;
  categories: WhatsappCategory[];
};

export type VoiceNoteInterpretation =
  | { status: 'interpreted'; interpretation: WhatsappInterpretation }
  | { status: 'limited' }
  | { status: 'failed' };

export type ReceiptRequest = {
  userId: string;
  image: WhatsappMedia;
  categories: WhatsappCategory[];
};

export type ReceiptReading =
  | { status: 'read'; movement: PendingMovement }
  | { status: 'not_receipt' }
  | { status: 'limited' }
  | { status: 'failed' };

const hasUsableSize = (media: WhatsappMedia, maxBytes: number) =>
  media.data.byteLength > 0 && media.data.byteLength <= maxBytes;

const isReadableReceiptImage = (image: WhatsappMedia) =>
  hasUsableSize(image, RECEIPT_IMAGE_MAX_BYTES) && RECEIPT_IMAGE_TYPES.has(image.mediaType);

const todayIsoDate = () => new Date().toISOString().slice(0, 10);

function toPendingMovement(extraction: ReceiptExtraction): PendingMovement {
  return {
    type: extraction.type,
    amount: extraction.amount,
    categoryId: extraction.categoryId,
    description: extraction.description || extraction.summary || null,
  };
}

@Injectable()
export class WhatsappMediaInterpreter {
  constructor(
    private readonly ai: AiService,
    private readonly aiQuota: AiQuota,
  ) {}

  async interpretVoiceNote({ userId, voiceNote, pending, categories }: VoiceNoteRequest): Promise<VoiceNoteInterpretation> {
    if (!hasUsableSize(voiceNote, VOICE_NOTE_MAX_BYTES)) {
      return { status: 'failed' };
    }
    if (!(await this.aiQuota.allowCall(userId, VOICE_NOTE_OPERATION))) {
      return { status: 'limited' };
    }

    try {
      const interpretation = await this.ai.generateObject({
        operation: VOICE_NOTE_OPERATION,
        prompt: buildInterpretationPrompt({ text: null, pending, categories }),
        schema: whatsappInterpretationSchema,
        file: voiceNote,
        timeoutMs: VOICE_NOTE_TIMEOUT_MS,
      });
      return { status: 'interpreted', interpretation };
    } catch {
      return { status: 'failed' };
    }
  }

  async readReceipt({ userId, image, categories }: ReceiptRequest): Promise<ReceiptReading> {
    if (!isReadableReceiptImage(image)) {
      return { status: 'failed' };
    }
    if (!(await this.aiQuota.allowCall(userId, RECEIPT_OPERATION))) {
      return { status: 'limited' };
    }

    let extraction: ReceiptExtraction;
    try {
      extraction = await this.ai.generateObject({
        operation: RECEIPT_OPERATION,
        prompt: buildReceiptReadingPrompt(categories, todayIsoDate()),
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
    return { status: 'read', movement: toPendingMovement(extraction) };
  }
}
