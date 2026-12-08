import type { User } from './user';

export abstract class UserRepository {
  abstract findById(id: string): Promise<User | null>;
  abstract findByEmail(email: string): Promise<User | null>;
  abstract create(user: User): Promise<User>;
  abstract delete(id: string): Promise<void>;
  abstract findOnboardingCompletedAt(id: string): Promise<Date | null>;
  abstract markOnboardingCompletedOnce(id: string, completedAt: Date): Promise<void>;
  abstract markEmailVerified(id: string, email: string): Promise<boolean>;
}
