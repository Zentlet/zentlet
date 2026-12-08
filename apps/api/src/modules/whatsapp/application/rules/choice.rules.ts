const CATEGORY_CHOICE_PREFIX = 'cat:';
const UNDO_CHOICE_PREFIX = 'undo:';
const CANCEL_CHOICE = 'cancel';

export type Choice =
  | { kind: 'category'; categoryId: string }
  | { kind: 'undo'; movementIds: string[] }
  | { kind: 'cancel' };

export const categoryChoiceId = (categoryId: string): string => `${CATEGORY_CHOICE_PREFIX}${categoryId}`;

export const undoChoiceId = (movementIds: string[]): string => `${UNDO_CHOICE_PREFIX}${movementIds.join(',')}`;

export const cancelChoiceId = (): string => CANCEL_CHOICE;

export function parseChoice(choiceId: string): Choice | null {
  if (choiceId === CANCEL_CHOICE) {
    return { kind: 'cancel' };
  }
  if (choiceId.startsWith(CATEGORY_CHOICE_PREFIX)) {
    return { kind: 'category', categoryId: choiceId.slice(CATEGORY_CHOICE_PREFIX.length) };
  }
  if (choiceId.startsWith(UNDO_CHOICE_PREFIX)) {
    const movementIds = choiceId.slice(UNDO_CHOICE_PREFIX.length).split(',').filter(Boolean);
    return movementIds.length ? { kind: 'undo', movementIds } : null;
  }
  return null;
}
