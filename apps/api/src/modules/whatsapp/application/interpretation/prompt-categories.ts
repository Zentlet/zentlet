import type { WhatsappCategory } from '../../domain/whatsapp-ledger/whatsapp-ledger';

const MAX_PROMPT_CATEGORIES = 60;
const MAX_CATEGORY_NAME_LENGTH = 40;

export function formatPromptCategories(categories: WhatsappCategory[]): string {
  return categories
    .slice(0, MAX_PROMPT_CATEGORIES)
    .map(({ id, name }) => `- ${id}: ${name.slice(0, MAX_CATEGORY_NAME_LENGTH)}`)
    .join('\n');
}
