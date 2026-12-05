import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import type { Category } from '../domain/category';
import { CategoryRepository } from '../domain/category.repository';

@Injectable()
export class PrismaCategoryRepository extends CategoryRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async save(category: Category): Promise<Category> {
    return this.prisma.category.upsert({
      where: { id: category.id },
      create: category,
      update: category,
    });
  }

  async findByUserId(userId: string): Promise<Category[]> {
    return this.prisma.category.findMany({ where: { userId } });
  }
}
