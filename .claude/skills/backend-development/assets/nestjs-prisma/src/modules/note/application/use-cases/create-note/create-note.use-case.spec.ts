import { describe, expect, it } from 'vitest';

import { MAX_NOTES_PER_USER, type Note } from '../../../domain/note';
import { NoteIdTakenError, NoteLimitReachedError } from '../../../domain/note.errors';
import { InMemoryNoteRepository } from '../../../infrastructure/in-memory-note.repository';
import type { CreateNoteInput } from './create-note.input';
import { CreateNoteUseCase } from './create-note.use-case';

const NOTE_ID = '5b3c1f8e-2d4a-4c6b-9e7f-1a2b3c4d5e6f';

function shoppingNoteFor(userId: string, id = NOTE_ID): CreateNoteInput {
  return { id, userId, title: 'Shopping' };
}

function storedNoteFor(userId: string): Note {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return { ...shoppingNoteFor(userId), body: null, createdAt: now, updatedAt: now };
}

class RepositoryWhoseReadMissesAConcurrentCreation extends InMemoryNoteRepository {
  async findById(): Promise<Note | null> {
    return null;
  }
}

describe('CreateNoteUseCase', () => {
  it('creates the note with the client id and reports it as created', async () => {
    const repository = new InMemoryNoteRepository();

    const result = await new CreateNoteUseCase(repository).execute(shoppingNoteFor('user-1'));

    expect(result.created).toBe(true);
    expect(result.note).toMatchObject({ id: NOTE_ID, userId: 'user-1', title: 'Shopping', body: null });
    expect(await repository.findById(NOTE_ID)).toEqual(result.note);
  });

  it('returns the existing note without creating it again when the same user retries the id', async () => {
    const repository = new InMemoryNoteRepository();
    const createNote = new CreateNoteUseCase(repository);
    const first = await createNote.execute(shoppingNoteFor('user-1'));

    const retried = await createNote.execute({ ...shoppingNoteFor('user-1'), title: 'Renamed on retry' });

    expect(retried).toEqual({ note: first.note, created: false });
  });

  it('rejects an id that already belongs to another user', async () => {
    const repository = new InMemoryNoteRepository();
    const createNote = new CreateNoteUseCase(repository);
    await createNote.execute(shoppingNoteFor('user-2'));

    await expect(createNote.execute(shoppingNoteFor('user-1'))).rejects.toBeInstanceOf(NoteIdTakenError);
  });

  it('rejects a new note once the user owns the maximum allowed', async () => {
    const repository = new InMemoryNoteRepository();
    const createNote = new CreateNoteUseCase(repository);
    for (let index = 0; index < MAX_NOTES_PER_USER; index++) {
      await createNote.execute(shoppingNoteFor('user-1', `owned-${index}`));
    }

    await expect(createNote.execute(shoppingNoteFor('user-1'))).rejects.toBeInstanceOf(NoteLimitReachedError);
  });

  it('returns the concurrently created note of the same user as not created', async () => {
    const repository = new RepositoryWhoseReadMissesAConcurrentCreation();
    const winner = storedNoteFor('user-1');
    await repository.create(winner);

    const result = await new CreateNoteUseCase(repository).execute(shoppingNoteFor('user-1'));

    expect(result).toEqual({ note: winner, created: false });
  });

  it('rejects the id when another user won the concurrent creation', async () => {
    const repository = new RepositoryWhoseReadMissesAConcurrentCreation();
    await repository.create(storedNoteFor('user-2'));

    await expect(new CreateNoteUseCase(repository).execute(shoppingNoteFor('user-1'))).rejects.toBeInstanceOf(
      NoteIdTakenError,
    );
  });
});
