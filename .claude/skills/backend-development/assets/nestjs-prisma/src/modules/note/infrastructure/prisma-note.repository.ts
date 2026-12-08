import { Injectable } from '@nestjs/common';
import type { Note as NoteRow } from '@prisma/client';

import { Logger } from '../../../shared/infrastructure/logger/logger';
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure/prisma/db-errors';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import type { Note } from '../domain/note';
import { NoteRepository } from '../domain/note.repository';

function toDomain(row: NoteRow): Note {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    body: row.body,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class PrismaNoteRepository extends NoteRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: Logger,
  ) {
    super();
  }

  async findByUserId(userId: string): Promise<Note[]> {
    const rows = await this.prisma.note.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
    return rows.map(toDomain);
  }

  async findById(id: string): Promise<Note | null> {
    const row = await this.prisma.note.findUnique({ where: { id } });
    return row ? toDomain(row) : null;
  }

  async findOwned(id: string, userId: string): Promise<Note | null> {
    const row = await this.prisma.note.findFirst({ where: { id, userId } });
    return row ? toDomain(row) : null;
  }

  async countOwned(userId: string): Promise<number> {
    return this.prisma.note.count({ where: { userId } });
  }

  async create(note: Note): Promise<Note | 'id_taken'> {
    try {
      const row = await this.prisma.note.create({
        data: { id: note.id, userId: note.userId, title: note.title, body: note.body },
      });
      return toDomain(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        return 'id_taken';
      }
      this.logger.error({ err: error, noteId: note.id }, 'note.create_failed');
      throw error;
    }
  }

  async deleteOwned(id: string, userId: string): Promise<'deleted' | 'not_found' | 'has_comments'> {
    try {
      const { count } = await this.prisma.note.deleteMany({ where: { id, userId } });
      if (count === 0) {
        return 'not_found';
      }
      return 'deleted';
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        return 'has_comments';
      }
      this.logger.error({ err: error, noteId: id }, 'note.delete_failed');
      throw error;
    }
  }
}
