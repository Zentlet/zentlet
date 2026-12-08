import { Module } from '@nestjs/common';

import { SubmitFeedbackUseCase } from './application/use-cases/submit-feedback/submit-feedback.use-case';
import { FeedbackRepository } from './domain/feedback.repository';
import { PrismaFeedbackRepository } from './infrastructure/prisma-feedback.repository';
import { FeedbackController } from './presentation/http/feedback.controller';
import { FeedbackRateLimitGuard } from './presentation/http/feedback-rate-limit.guard';

@Module({
  controllers: [FeedbackController],
  providers: [
    SubmitFeedbackUseCase,
    FeedbackRateLimitGuard,
    { provide: FeedbackRepository, useClass: PrismaFeedbackRepository },
  ],
  exports: [SubmitFeedbackUseCase],
})
export class FeedbackModule {}
