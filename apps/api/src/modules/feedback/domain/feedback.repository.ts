import type { Feedback } from './feedback';

export abstract class FeedbackRepository {
  abstract create(feedback: Feedback): Promise<Feedback>;
}
