import type { AiQuota } from '../../../../shared/infrastructure/ai/ai-quota';
import type { AiService } from '../../../../shared/infrastructure/ai/ai.service';
import { buildReceiptReadingPrompt } from './receipt-reading.prompt';
import {
  RECEIPT_IMAGE_MAX_BYTES,
  RECEIPT_IMAGE_TYPES,
  type ReceiptExtraction,
  receiptExtractionSchema,
  receiptReadingInputSchema,
} from './receipt-reading.schema';

const OPERATION = 'transaction.scan_receipt';
const TIMEOUT_MS = 30_000;

export type ReceiptImage = {
  data: Uint8Array;
  mediaType: string;
};

export type ReceiptReadingRequest = {
  image: ReceiptImage | null;
  categories: unknown;
  today: unknown;
};

export type ReceiptReadingError = 'not_receipt' | 'invalid_image' | 'limited' | 'failed';

export type ReceiptReadingResult = { ok: true; extraction: ReceiptExtraction } | { ok: false; error: ReceiptReadingError };

export type ReceiptReadingDependencies = {
  ai: AiService;
  aiQuota: AiQuota;
};

const isReadableReceiptImage = (image: ReceiptImage | null): image is ReceiptImage =>
  image !== null &&
  image.data.byteLength > 0 &&
  image.data.byteLength <= RECEIPT_IMAGE_MAX_BYTES &&
  RECEIPT_IMAGE_TYPES.includes(image.mediaType);

export async function readReceipt(
  { ai, aiQuota }: ReceiptReadingDependencies,
  userId: string,
  request: ReceiptReadingRequest,
): Promise<ReceiptReadingResult> {
  const parsed = receiptReadingInputSchema.safeParse({ categories: request.categories, today: request.today });
  if (!isReadableReceiptImage(request.image) || !parsed.success) {
    return { ok: false, error: 'invalid_image' };
  }
  if (!(await aiQuota.allowCall(userId, OPERATION))) {
    return { ok: false, error: 'limited' };
  }

  let extraction: ReceiptExtraction;
  try {
    extraction = await ai.generateObject({
      operation: OPERATION,
      prompt: buildReceiptReadingPrompt(parsed.data.categories, parsed.data.today),
      schema: receiptExtractionSchema,
      file: request.image,
      timeoutMs: TIMEOUT_MS,
    });
  } catch {
    return { ok: false, error: 'failed' };
  }

  if (!extraction.isReceipt && !extraction.amount) {
    return { ok: false, error: 'not_receipt' };
  }
  return { ok: true, extraction };
}
