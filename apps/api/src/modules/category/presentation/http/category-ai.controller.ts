import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import type { Response } from 'express';

import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { GenerateCategoryStylesUseCase } from '../../application/use-cases/generate-category-styles/generate-category-styles.use-case';
import { type GenerateCategoryStylesBody, generateCategoryStylesSchema } from './schemas/generate-category-styles.schema';

@Controller('api/ai')
export class CategoryAiController {
  constructor(private readonly generateCategoryStyles: GenerateCategoryStylesUseCase) {}

  @Post('category-styles')
  @HttpCode(HttpStatus.OK)
  async categoryStyles(
    @CurrentUser() user: User,
    @Body(new UnprocessableEntitySchemaPipe(generateCategoryStylesSchema, 'Invalid body')) body: GenerateCategoryStylesBody,
    @Res() response: Response,
  ): Promise<void> {
    const stylesOrJsonNullWhenNoneUsable = await this.generateCategoryStyles.execute({ userId: user.id, prompt: body.prompt });
    response.json(stylesOrJsonNullWhenNoneUsable);
  }
}
