import { Injectable } from '@nestjs/common';

import { AiQuota } from '../../../../../shared/infrastructure/ai/ai-quota';
import { AiService } from '../../../../../shared/infrastructure/ai/ai.service';
import type { SuggestTransactionCategoryInput } from './suggest-transaction-category.input';
import { buildTransactionCategoryPrompt } from './transaction-category.prompt';
import { type TransactionSuggestion, transactionSuggestionSchema } from './transaction-suggestion.schema';

const OPERATION = 'transaction.suggest_category';
const MAX_DESCRIPTION_LENGTH = 80;
const MIN_DESCRIPTION_LENGTH = 3;

@Injectable()
export class SuggestTransactionCategoryUseCase {
  constructor(
    private readonly ai: AiService,
    private readonly aiQuota: AiQuota,
  ) {}

  async execute(input: SuggestTransactionCategoryInput): Promise<TransactionSuggestion | null> {
    const description = input.description.trim().slice(0, MAX_DESCRIPTION_LENGTH);
    if (description.length < MIN_DESCRIPTION_LENGTH || input.categories.length === 0) {
      return null;
    }
    if (!(await this.aiQuota.allowCall(input.userId, OPERATION))) {
      return null;
    }

    let suggestion: TransactionSuggestion;
    try {
      suggestion = await this.ai.generateObject({
        operation: OPERATION,
        prompt: buildTransactionCategoryPrompt(description, input.categories),
        schema: transactionSuggestionSchema,
      });
    } catch {
      return null;
    }

    const isOneOfTheSentCategories = input.categories.some((category) => category.id === suggestion.categoryId);
    return { categoryId: isOneOfTheSentCategories ? suggestion.categoryId : null, type: suggestion.type };
  }
}
