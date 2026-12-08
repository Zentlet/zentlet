import { Injectable } from '@nestjs/common';

import { AiQuota } from '../../../../../shared/infrastructure/ai/ai-quota';
import { AiService } from '../../../../../shared/infrastructure/ai/ai.service';
import { sanitizeCategorySuggestions } from '../../../domain/category-suggestions';
import { buildCategoryStylesPrompt } from './category-styles.prompt';
import { type CategoryStyles, categoryStylesSchema } from './category-styles.schema';
import type { GenerateCategoryStylesInput } from './generate-category-styles.input';

const OPERATION = 'category.generate';
const MAX_PROMPT_LENGTH = 60;

@Injectable()
export class GenerateCategoryStylesUseCase {
  constructor(
    private readonly ai: AiService,
    private readonly aiQuota: AiQuota,
  ) {}

  async execute(input: GenerateCategoryStylesInput): Promise<CategoryStyles | null> {
    const categoryName = input.prompt.trim().slice(0, MAX_PROMPT_LENGTH);
    if (!(await this.aiQuota.allowCall(input.userId, OPERATION))) {
      return null;
    }

    const generated = await this.ai.generateObject({
      operation: OPERATION,
      prompt: buildCategoryStylesPrompt(categoryName),
      schema: categoryStylesSchema,
    });

    const usableStyles = sanitizeCategorySuggestions(generated.categories);
    return usableStyles ? { categories: usableStyles } : null;
  }
}
