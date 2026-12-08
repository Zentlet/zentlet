import type { Note } from '../../domain/note';

export type NoteResponse = {
  id: string;
  title: string;
  body: string | null;
  createdAt: string;
  updatedAt: string;
};

export function toNoteResponse(note: Note): NoteResponse {
  return {
    id: note.id,
    title: note.title,
    body: note.body,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
  };
}
