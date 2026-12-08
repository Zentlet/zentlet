import { Injectable } from '@nestjs/common';

import type { Note } from '../../../domain/note';
import { NoteRepository } from '../../../domain/note.repository';
import type { ListNotesInput } from './list-notes.input';

@Injectable()
export class ListNotesUseCase {
  constructor(private readonly noteRepository: NoteRepository) {}

  execute(input: ListNotesInput): Promise<Note[]> {
    return this.noteRepository.findByUserId(input.userId);
  }
}
