import type { Note } from './note';

export abstract class NoteRepository {
  abstract findByUserId(userId: string): Promise<Note[]>;
  abstract findById(id: string): Promise<Note | null>;
  abstract findOwned(id: string, userId: string): Promise<Note | null>;
  abstract countOwned(userId: string): Promise<number>;
  abstract create(note: Note): Promise<Note | 'id_taken'>;
  abstract deleteOwned(id: string, userId: string): Promise<'deleted' | 'not_found' | 'has_comments'>;
}
