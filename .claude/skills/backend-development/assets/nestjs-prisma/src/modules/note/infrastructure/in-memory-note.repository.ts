import { Injectable } from '@nestjs/common';

import type { Note } from '../domain/note';
import { NoteRepository } from '../domain/note.repository';

@Injectable()
export class InMemoryNoteRepository extends NoteRepository {
  private readonly notes = new Map<string, Note>();
  private readonly noteIdsWithComments = new Set<string>();

  addCommentTo(noteId: string): void {
    this.noteIdsWithComments.add(noteId);
  }

  async findByUserId(userId: string): Promise<Note[]> {
    return [...this.notes.values()]
      .filter((note) => note.userId === userId)
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
  }

  async findById(id: string): Promise<Note | null> {
    return this.notes.get(id) ?? null;
  }

  async findOwned(id: string, userId: string): Promise<Note | null> {
    const note = this.notes.get(id);
    if (!note || note.userId !== userId) {
      return null;
    }
    return note;
  }

  async countOwned(userId: string): Promise<number> {
    return (await this.findByUserId(userId)).length;
  }

  async create(note: Note): Promise<Note | 'id_taken'> {
    if (this.notes.has(note.id)) {
      return 'id_taken';
    }
    this.notes.set(note.id, note);
    return note;
  }

  async deleteOwned(id: string, userId: string): Promise<'deleted' | 'not_found' | 'has_comments'> {
    const existing = await this.findOwned(id, userId);
    if (!existing) {
      return 'not_found';
    }
    if (this.noteIdsWithComments.has(id)) {
      return 'has_comments';
    }
    this.notes.delete(id);
    return 'deleted';
  }
}
