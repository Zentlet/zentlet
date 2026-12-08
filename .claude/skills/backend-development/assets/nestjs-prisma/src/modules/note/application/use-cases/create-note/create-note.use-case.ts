import { Injectable } from '@nestjs/common';

import { MAX_NOTES_PER_USER, type Note } from '../../../domain/note';
import { NoteIdTakenError, NoteLimitReachedError } from '../../../domain/note.errors';
import { NoteRepository } from '../../../domain/note.repository';
import type { CreateNoteInput } from './create-note.input';
import type { CreateNoteOutput } from './create-note.output';

@Injectable()
export class CreateNoteUseCase {
  constructor(private readonly noteRepository: NoteRepository) {}

  async execute(input: CreateNoteInput): Promise<CreateNoteOutput> {
    const existing = await this.noteRepository.findById(input.id);
    if (existing) {
      if (existing.userId !== input.userId) {
        throw new NoteIdTakenError(input.id);
      }
      return { note: existing, created: false };
    }

    const ownedCount = await this.noteRepository.countOwned(input.userId);
    if (ownedCount >= MAX_NOTES_PER_USER) {
      throw new NoteLimitReachedError(MAX_NOTES_PER_USER);
    }

    const now = new Date();
    const draft: Note = {
      id: input.id,
      userId: input.userId,
      title: input.title,
      body: input.body ?? null,
      createdAt: now,
      updatedAt: now,
    };

    const created = await this.noteRepository.create(draft);
    if (created !== 'id_taken') {
      return { note: created, created: true };
    }

    return this.recoverFromLostIdRace(input.id, input.userId);
  }

  private async recoverFromLostIdRace(id: string, userId: string): Promise<CreateNoteOutput> {
    const retried = await this.noteRepository.findOwned(id, userId);
    if (!retried) {
      throw new NoteIdTakenError(id);
    }
    return { note: retried, created: false };
  }
}
