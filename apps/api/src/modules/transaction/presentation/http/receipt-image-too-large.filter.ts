import { type ArgumentsHost, Catch, type ExceptionFilter, HttpStatus, PayloadTooLargeException } from '@nestjs/common';
import type { Response } from 'express';

import type { ReceiptReadingResult } from '../../application/ai/read-receipt';

export const INVALID_RECEIPT_IMAGE: ReceiptReadingResult = { ok: false, error: 'invalid_image' };

@Catch(PayloadTooLargeException)
export class ReceiptImageTooLargeFilter implements ExceptionFilter {
  catch(_exception: PayloadTooLargeException, host: ArgumentsHost): void {
    host.switchToHttp().getResponse<Response>().status(HttpStatus.OK).json(INVALID_RECEIPT_IMAGE);
  }
}
