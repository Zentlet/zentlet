import type { RecordableMovement, WhatsappCategory } from '../../domain/whatsapp-ledger/whatsapp-ledger';
import type { MovementType, PendingMovement } from '../../domain/whatsapp-link/whatsapp-link';

const MAX_AMOUNT = 9_999_999_999;
const MAX_DESCRIPTION_LENGTH = 200;
const AMOUNT_PATTERN = /(-?\d+(?:[.,]\d{1,2})?)/;

export function parseAmount(text: string): number | null {
  const match = AMOUNT_PATTERN.exec(text);
  if (!match) {
    return null;
  }

  const value = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(value) || value <= 0 || value > MAX_AMOUNT) {
    return null;
  }

  return Math.round(value * 100) / 100;
}

function validAmount(amount: number | null): number | null {
  if (amount === null || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  const roundedToCents = Math.round(amount * 100) / 100;
  return roundedToCents > 0 && roundedToCents <= MAX_AMOUNT ? roundedToCents : null;
}

export function sanitizeMovement(movement: PendingMovement, categories: WhatsappCategory[]): PendingMovement {
  const isKnownCategory = categories.some((category) => category.id === movement.categoryId);
  return {
    type: movement.type === 'income' || movement.type === 'expense' ? movement.type : null,
    amount: validAmount(movement.amount),
    categoryId: isKnownCategory ? movement.categoryId : null,
    description: movement.description?.trim().slice(0, MAX_DESCRIPTION_LENGTH) || null,
  };
}

export function mergeMovement(base: PendingMovement, patch: PendingMovement): PendingMovement {
  return {
    type: patch.type ?? base.type,
    amount: patch.amount ?? base.amount,
    categoryId: patch.categoryId ?? base.categoryId,
    description: base.description ?? patch.description,
  };
}

export function missingField(movement: PendingMovement): 'amount' | 'category' | null {
  if (movement.amount === null) {
    return 'amount';
  }
  if (movement.categoryId === null) {
    return 'category';
  }
  return null;
}

export const defaultMovementType = (type: MovementType | null): MovementType => type ?? 'expense';

function fallbackDescription(movement: PendingMovement, categories: WhatsappCategory[]): string {
  return movement.description ?? categories.find((category) => category.id === movement.categoryId)?.name ?? '';
}

export function toRecordableMovement(movement: PendingMovement, categories: WhatsappCategory[]): RecordableMovement | null {
  if (movement.amount === null || movement.categoryId === null) {
    return null;
  }

  return {
    type: defaultMovementType(movement.type),
    amount: movement.amount,
    categoryId: movement.categoryId,
    description: fallbackDescription(movement, categories),
  };
}
