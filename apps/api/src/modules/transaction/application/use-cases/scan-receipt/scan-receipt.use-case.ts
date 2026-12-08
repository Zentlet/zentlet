import { Injectable } from '@nestjs/common';

import { AiQuota } from '../../../../../shared/infrastructure/ai/ai-quota';
import { AiService } from '../../../../../shared/infrastructure/ai/ai.service';
import { readReceipt, type ReceiptReadingResult } from '../../ai/read-receipt';
import type { ScanReceiptInput } from './scan-receipt.input';

@Injectable()
export class ScanReceiptUseCase {
  constructor(
    private readonly ai: AiService,
    private readonly aiQuota: AiQuota,
  ) {}

  execute({ userId, ...request }: ScanReceiptInput): Promise<ReceiptReadingResult> {
    return readReceipt({ ai: this.ai, aiQuota: this.aiQuota }, userId, request);
  }
}
