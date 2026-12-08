import type { ReadyMovement, WhatsappCategory } from '../../domain/whatsapp-ledger/whatsapp-ledger';
import type { MovementDraft } from '../../domain/whatsapp-link/whatsapp-link';
import { isCalendarIsoDate } from './iso-date.rules';
import { roundToCents } from './money.rules';

const MAX_DRAFTS_PER_MESSAGE = 5;
const MAX_AMOUNT = 9_999_999_999;
const MAX_DESCRIPTION_LENGTH = 200;

export type MissingField = 'amount' | 'category';

export function validAmountOrNull(amount: number | null): number | null {
  if (amount === null || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }
  const cents = roundToCents(amount);
  return cents > 0 && cents <= MAX_AMOUNT ? cents : null;
}

export function sanitizeMovement(movement: MovementDraft, categories: WhatsappCategory[]): MovementDraft {
  const description = movement.description?.trim().slice(0, MAX_DESCRIPTION_LENGTH) || null;
  const isKnownCategory = categories.some((category) => category.id === movement.categoryId);
  return {
    type: movement.type === 'income' || movement.type === 'expense' ? movement.type : null,
    amount: validAmountOrNull(movement.amount),
    categoryId: isKnownCategory ? movement.categoryId : null,
    description,
    date: movement.date && isCalendarIsoDate(movement.date) ? movement.date : null,
  };
}

export function sanitizeMovements(movements: MovementDraft[], categories: WhatsappCategory[]): MovementDraft[] {
  return movements
    .slice(0, MAX_DRAFTS_PER_MESSAGE)
    .map((movement) => sanitizeMovement(movement, categories))
    .filter((movement) => movement.amount !== null || movement.description !== null);
}

export function mergeKeepingOriginalDescription(base: MovementDraft, patch: MovementDraft): MovementDraft {
  return {
    type: patch.type ?? base.type,
    amount: patch.amount ?? base.amount,
    categoryId: patch.categoryId ?? base.categoryId,
    description: base.description ?? patch.description,
    date: patch.date ?? base.date,
  };
}

export function missingField(movement: MovementDraft): MissingField | null {
  if (movement.amount === null) {
    return 'amount';
  }
  if (movement.categoryId === null) {
    return 'category';
  }
  return null;
}

export function splitReady(drafts: MovementDraft[]): { ready: MovementDraft[]; pending: MovementDraft[] } {
  return {
    ready: drafts.filter((draft) => missingField(draft) === null),
    pending: drafts.filter((draft) => missingField(draft) !== null),
  };
}

export function toReadyMovement(movement: MovementDraft, today: string, categories: WhatsappCategory[]): ReadyMovement {
  const category = categories.find(({ id }) => id === movement.categoryId);
  return {
    type: movement.type ?? 'expense',
    amount: movement.amount ?? 0,
    categoryId: movement.categoryId ?? '',
    description: movement.description ?? category?.name ?? '',
    date: movement.date ?? today,
  };
}
