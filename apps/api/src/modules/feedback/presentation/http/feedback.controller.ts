import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Post, UseGuards } from '@nestjs/common';

import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import type { SubmitFeedbackOutput } from '../../application/use-cases/submit-feedback/submit-feedback.output';
import { SubmitFeedbackUseCase } from '../../application/use-cases/submit-feedback/submit-feedback.use-case';
import { FeedbackRateLimitGuard } from './feedback-rate-limit.guard';
import { type SubmitFeedbackBody, submitFeedbackSchema } from './schemas/submit-feedback.schema';

@Controller('api/feedback')
export class FeedbackController {
  constructor(private readonly submitFeedback: SubmitFeedbackUseCase) {}

  @Post()
  @UseGuards(FeedbackRateLimitGuard)
  submit(
    @CurrentUser() user: User,
    @Body(new UnprocessableEntitySchemaPipe(submitFeedbackSchema, 'Invalid body')) body: SubmitFeedbackBody,
  ): Promise<SubmitFeedbackOutput> {
    return this.submitFeedback.execute({
      userId: user.id,
      message: body.message,
      type: body.type,
      context: body.context,
    });
  }
}
