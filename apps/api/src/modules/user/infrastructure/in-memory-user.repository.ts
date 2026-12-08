import { Injectable } from '@nestjs/common';

import type { User } from '../domain/user';
import { UserRepository } from '../domain/user.repository';

@Injectable()
export class InMemoryUserRepository extends UserRepository {
  private readonly users = new Map<string, User>();
  private readonly onboardingCompletedAtByUserId = new Map<string, Date>();

  async findById(id: string): Promise<User | null> {
    return this.users.get(id) ?? null;
  }

  async findByEmail(email: string): Promise<User | null> {
    return (
      [...this.users.values()].find((user) => user.email === email) ?? null
    );
  }

  async create(user: User): Promise<User> {
    this.users.set(user.id, user);
    return user;
  }

  async delete(id: string): Promise<void> {
    this.users.delete(id);
    this.onboardingCompletedAtByUserId.delete(id);
  }

  async findOnboardingCompletedAt(id: string): Promise<Date | null> {
    return this.onboardingCompletedAtByUserId.get(id) ?? null;
  }

  async markOnboardingCompletedOnce(id: string, completedAt: Date): Promise<void> {
    if (!this.users.has(id) || this.onboardingCompletedAtByUserId.has(id)) {
      return;
    }
    this.onboardingCompletedAtByUserId.set(id, completedAt);
  }

  async markEmailVerified(id: string, email: string): Promise<boolean> {
    const user = this.users.get(id);
    if (!user || user.email !== email) {
      return false;
    }
    this.users.set(id, { ...user, emailVerified: true });
    return true;
  }
}
