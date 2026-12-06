import { Injectable } from '@nestjs/common';

import type { User } from '../domain/user';
import { UserRepository } from '../domain/user.repository';

@Injectable()
export class InMemoryUserRepository extends UserRepository {
  private readonly users = new Map<string, User>();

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
  }

  async findOnboardingCompletedAt(): Promise<Date | null> {
    return null;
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
