import { CurrentUser } from '@nestjs/authentication';
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';

import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import type { ReceiptReadingResult } from '../../application/ai/read-receipt';
import { RECEIPT_IMAGE_MAX_BYTES } from '../../application/ai/receipt-reading.schema';
import { ScanReceiptUseCase } from '../../application/use-cases/scan-receipt/scan-receipt.use-case';
import { SuggestTransactionCategoryUseCase } from '../../application/use-cases/suggest-transaction-category/suggest-transaction-category.use-case';
import { INVALID_RECEIPT_IMAGE, ReceiptImageTooLargeFilter } from './receipt-image-too-large.filter';
import {
  type SuggestTransactionCategoryBody,
  suggestTransactionCategorySchema,
} from './schemas/suggest-transaction-category.schema';

type UploadedReceiptImage = {
  buffer: Buffer;
  mimetype: string;
};

type ReceiptFormFields = {
  categories?: unknown;
  today?: unknown;
};

function firstFieldValue(value: unknown): string | null {
  const first: unknown = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' ? first : null;
}

function parseCategoriesField(value: unknown): unknown {
  try {
    return JSON.parse(firstFieldValue(value) ?? '[]');
  } catch {
    return null;
  }
}

@Controller('api/ai')
export class TransactionAiController {
  constructor(
    private readonly suggestTransactionCategory: SuggestTransactionCategoryUseCase,
    private readonly scanReceipt: ScanReceiptUseCase,
  ) {}

  @Post('category-suggestion')
  @HttpCode(HttpStatus.OK)
  async categorySuggestion(
    @CurrentUser() user: User,
    @Body(new UnprocessableEntitySchemaPipe(suggestTransactionCategorySchema, 'Invalid body'))
    body: SuggestTransactionCategoryBody,
    @Res() response: Response,
  ): Promise<void> {
    const suggestionOrJsonNullWhenNone = await this.suggestTransactionCategory.execute({
      userId: user.id,
      description: body.description,
      categories: body.categories,
    });
    response.json(suggestionOrJsonNullWhenNone);
  }

  @Post('receipt')
  @HttpCode(HttpStatus.OK)
  @UseFilters(ReceiptImageTooLargeFilter)
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: RECEIPT_IMAGE_MAX_BYTES } }))
  async receipt(
    @CurrentUser() user: User,
    @UploadedFile() image: UploadedReceiptImage | undefined,
    @Body() fields: ReceiptFormFields,
  ): Promise<ReceiptReadingResult> {
    const categories = parseCategoriesField(fields.categories);
    if (!image || categories === null) {
      return INVALID_RECEIPT_IMAGE;
    }

    return this.scanReceipt.execute({
      userId: user.id,
      image: { data: image.buffer, mediaType: image.mimetype },
      categories,
      today: firstFieldValue(fields.today),
    });
  }
}
