import { Injectable } from '@nestjs/common';
import { type Category as CategoryRow, Prisma } from '@repo/database';
import { z } from 'zod';

import { Logger } from '../../../shared/infrastructure/logger/logger';
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure/prisma/db-errors';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import type { Category, CategoryChanges, CategoryIconSuggestion } from '../domain/category';
import { CategoryRepository } from '../domain/category.repository';

const storedSuggestionsSchema = z
  .array(z.object({ icon: z.string(), color: z.string() }))
  .nullable()
  .catch(null);

function toDomain(row: CategoryRow): Category {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    icon: row.icon,
    color: row.color,
    description: row.description,
    aiSuggestions: storedSuggestionsSchema.parse(row.aiSuggestions),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toStoredSuggestions(suggestions: CategoryIconSuggestion[] | null) {
  return suggestions ?? Prisma.DbNull;
}

function toStoredChanges({ aiSuggestions, ...fields }: CategoryChanges) {
  if (aiSuggestions === undefined) {
    return fields;
  }
  return { ...fields, aiSuggestions: toStoredSuggestions(aiSuggestions) };
}

@Injectable()
export class PrismaCategoryRepository extends CategoryRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: Logger,
  ) {
    super();
  }

  async findByUserId(userId: string): Promise<Category[]> {
    try {
      const rows = await this.prisma.category.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
      return rows.map(toDomain);
    } catch (error) {
      this.logger.error({ err: error, userId }, 'category.find_by_user_id_failed');
      throw error;
    }
  }

  async findById(id: string): Promise<Category | null> {
    const row = await this.prisma.category.findUnique({ where: { id } });
    return row ? toDomain(row) : null;
  }

  async findOwned(id: string, userId: string): Promise<Category | null> {
    const row = await this.prisma.category.findFirst({ where: { id, userId } });
    return row ? toDomain(row) : null;
  }

  async countOwned(userId: string): Promise<number> {
    return this.prisma.category.count({ where: { userId } });
  }

  async create(category: Category): Promise<Category | 'id_taken'> {
    try {
      const row = await this.prisma.category.create({
        data: {
          id: category.id,
          userId: category.userId,
          name: category.name,
          icon: category.icon,
          color: category.color,
          description: category.description,
          aiSuggestions: toStoredSuggestions(category.aiSuggestions),
        },
      });
      return toDomain(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        return 'id_taken';
      }
      this.logger.error({ err: error, categoryId: category.id }, 'category.create_failed');
      throw error;
    }
  }

  async updateOwned(id: string, userId: string, changes: CategoryChanges): Promise<Category | null> {
    const { count } = await this.prisma.category.updateMany({ where: { id, userId }, data: toStoredChanges(changes) });
    if (count === 0) {
      return null;
    }
    return this.findOwned(id, userId);
  }

  async deleteOwned(id: string, userId: string): Promise<'deleted' | 'not_found' | 'has_transactions'> {
    try {
      const { count } = await this.prisma.category.deleteMany({ where: { id, userId } });
      return count === 0 ? 'not_found' : 'deleted';
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        return 'has_transactions';
      }
      this.logger.error({ err: error, categoryId: id }, 'category.delete_failed');
      throw error;
    }
  }
}
