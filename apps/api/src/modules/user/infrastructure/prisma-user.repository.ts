import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import type { User } from '../domain/user';
import { UserRepository } from '../domain/user.repository';

@Injectable()
export class PrismaUserRepository extends UserRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async create(user: User): Promise<User> {
    return this.prisma.user.create({ data: user });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.user.deleteMany({ where: { id } });
  }

  async findOnboardingCompletedAt(id: string): Promise<Date | null> {
    const row = await this.prisma.user.findUnique({
      where: { id },
      select: { onboardingCompletedAt: true },
    });
    return row?.onboardingCompletedAt ?? null;
  }

  async markOnboardingCompletedOnce(id: string, completedAt: Date): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id, onboardingCompletedAt: null },
      data: { onboardingCompletedAt: completedAt },
    });
  }

  async markEmailVerified(id: string, email: string): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: { id, email },
      data: { emailVerified: true },
    });
    return count > 0;
  }
}
