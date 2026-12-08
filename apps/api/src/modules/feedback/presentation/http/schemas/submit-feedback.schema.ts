import { z } from 'zod';

import { FEEDBACK_CONTEXT_LIMITS, FEEDBACK_MESSAGE_MAX_LENGTH, FEEDBACK_TYPES } from '../../../domain/feedback';

const feedbackContextSchema = z.object({
  locale: z.string().max(FEEDBACK_CONTEXT_LIMITS.locale).optional(),
  path: z.string().max(FEEDBACK_CONTEXT_LIMITS.path).optional(),
  userAgent: z.string().max(FEEDBACK_CONTEXT_LIMITS.userAgent).optional(),
  online: z.boolean().optional(),
});

export const submitFeedbackSchema = z.object({
  message: z.string().trim().min(1).max(FEEDBACK_MESSAGE_MAX_LENGTH),
  type: z.enum(FEEDBACK_TYPES).default('comment'),
  context: feedbackContextSchema.optional(),
});
export type SubmitFeedbackBody = z.infer<typeof submitFeedbackSchema>;
