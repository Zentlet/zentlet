import type { Note } from '../../../domain/note';

export type CreateNoteOutput = {
  note: Note;
  created: boolean;
};
