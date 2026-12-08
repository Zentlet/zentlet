import type { ChatProfile } from '../chat-profile';
import type { MovementType } from '../whatsapp-link/whatsapp-link';

export type WhatsappCategory = {
  id: string;
  name: string;
};

export type ReadyMovement = {
  type: MovementType;
  amount: number;
  categoryId: string;
  description: string;
  date: string;
};

export type SummaryPeriod = {
  from: string;
  to: string;
};

export type CategoryTotals = {
  expense: number;
  income: number;
};

export type LedgerSummary = {
  count: number;
  expenseTotal: number;
  incomeTotal: number;
  byCategory: Record<string, CategoryTotals>;
};

export abstract class WhatsappLedger {
  abstract profile(userId: string): Promise<ChatProfile>;
  abstract categoriesMostUsedFirst(userId: string): Promise<WhatsappCategory[]>;
  abstract recordReturningFalseWhenRejected(userId: string, movementId: string, movement: ReadyMovement): Promise<boolean>;
  abstract removeReturningCount(userId: string, movementIds: string[]): Promise<number>;
  abstract summarize(userId: string, period: SummaryPeriod): Promise<LedgerSummary>;
}
