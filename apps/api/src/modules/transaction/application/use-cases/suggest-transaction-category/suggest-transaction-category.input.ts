import type { PromptCategory } from '../../ai/prompt-categories';

export type SuggestTransactionCategoryInput = {
  userId: string;
  description: string;
  categories: PromptCategory[];
};
