import type { ReceiptReadingRequest } from '../../ai/read-receipt';

export type ScanReceiptInput = ReceiptReadingRequest & {
  userId: string;
};
