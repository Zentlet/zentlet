import { Module } from '@nestjs/common';
import { SubmitFeedbackUseCase } from './application/use-cases/submit-feedback/submit-feedback.use-case';
import { FeedbackRepository } from './domain/feedback.repository';
import { PrismaFeedbackRepository } from './infrastructure/prisma-feedback.repository';

@Module({
  providers: [SubmitFeedbackUseCase, { provide: FeedbackRepository, useClass: PrismaFeedbackRepository }],
  exports: [SubmitFeedbackUseCase],
})
export class FeedbackModule {}
