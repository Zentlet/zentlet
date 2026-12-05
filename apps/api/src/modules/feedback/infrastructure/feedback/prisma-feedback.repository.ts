import { Injectable } from '@nestjs/common';
import type { Feedback as FeedbackRow, Prisma } from '@repo/database';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import type { Feedback, FeedbackContext, FeedbackStatus, FeedbackType } from '../../domain/feedback/feedback';
import { FeedbackRepository } from '../../domain/feedback/feedback.repository';

function toDomain(row: FeedbackRow): Feedback {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type as FeedbackType,
    status: row.status as FeedbackStatus,
    message: row.message,
    context: (row.context as FeedbackContext | null) ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class PrismaFeedbackRepository extends FeedbackRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(feedback: Feedback): Promise<Feedback> {
    const row = await this.prisma.feedback.create({
      data: {
        id: feedback.id,
        userId: feedback.userId,
        type: feedback.type,
        status: feedback.status,
        message: feedback.message,
        context: (feedback.context ?? undefined) as Prisma.InputJsonValue | undefined,
        createdAt: feedback.createdAt,
        updatedAt: feedback.updatedAt,
      },
    });
    return toDomain(row);
  }
}
