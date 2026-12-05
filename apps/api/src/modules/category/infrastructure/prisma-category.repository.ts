import { Injectable } from '@nestjs/common';
import type { Category as CategoryRow } from '@repo/database';
import { Logger } from '../../../shared/infrastructure/logger/logger';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import type { Category } from '../domain/category';
import { CategoryRepository } from '../domain/category.repository';

function toDomain(row: CategoryRow): Category {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    icon: row.icon,
    color: row.color,
    description: row.description,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class PrismaCategoryRepository extends CategoryRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: Logger,
  ) {
    super();
  }

  async save(category: Category): Promise<Category> {
    try {
      const row = await this.prisma.category.upsert({
        where: { id: category.id },
        create: {
          id: category.id,
          userId: category.userId,
          name: category.name,
          icon: category.icon,
          color: category.color,
          description: category.description,
        },
        update: {
          name: category.name,
          icon: category.icon,
          color: category.color,
          description: category.description,
        },
      });
      return toDomain(row);
    } catch (error) {
      this.logger.error({ err: error, categoryId: category.id }, 'category.save_failed');
      throw error;
    }
  }

  async findByUserId(userId: string): Promise<Category[]> {
    try {
      const rows = await this.prisma.category.findMany({ where: { userId } });
      return rows.map(toDomain);
    } catch (error) {
      this.logger.error({ err: error, userId }, 'category.find_by_user_id_failed');
      throw error;
    }
  }
}
