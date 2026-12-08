import { Injectable } from '@nestjs/common';

import { NoteHasCommentsError, NoteNotFoundError } from '../../../domain/note.errors';
import { NoteRepository } from '../../../domain/note.repository';
import type { DeleteNoteInput } from './delete-note.input';

@Injectable()
export class DeleteNoteUseCase {
  constructor(private readonly noteRepository: NoteRepository) {}

  async execute(input: DeleteNoteInput): Promise<void> {
    const outcome = await this.noteRepository.deleteOwned(input.id, input.userId);
    if (outcome === 'not_found') {
      throw new NoteNotFoundError(input.id);
    }
    if (outcome === 'has_comments') {
      throw new NoteHasCommentsError(input.id);
    }
  }
}
