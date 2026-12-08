import { HttpException, HttpStatus } from '@nestjs/common';

import { NoteHasCommentsError, NoteIdTakenError, NoteLimitReachedError, NoteNotFoundError } from '../../domain/note.errors';

export function rethrowAsNoteHttpException(error: unknown): never {
  if (error instanceof NoteNotFoundError) {
    throw new HttpException({ message: 'Note not found' }, HttpStatus.NOT_FOUND);
  }
  if (error instanceof NoteIdTakenError) {
    throw new HttpException({ message: 'Note id already in use' }, HttpStatus.CONFLICT);
  }
  if (error instanceof NoteLimitReachedError) {
    throw new HttpException({ message: 'Note limit reached' }, HttpStatus.UNPROCESSABLE_ENTITY);
  }
  if (error instanceof NoteHasCommentsError) {
    throw new HttpException({ message: 'Note has comments' }, HttpStatus.CONFLICT);
  }
  throw error;
}
