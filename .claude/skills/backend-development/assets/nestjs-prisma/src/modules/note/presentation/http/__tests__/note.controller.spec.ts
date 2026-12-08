import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { CreateNoteUseCase } from '../../../application/use-cases/create-note/create-note.use-case';
import { DeleteNoteUseCase } from '../../../application/use-cases/delete-note/delete-note.use-case';
import { ListNotesUseCase } from '../../../application/use-cases/list-notes/list-notes.use-case';
import type { Note } from '../../../domain/note';
import { NoteRepository } from '../../../domain/note.repository';
import { InMemoryNoteRepository } from '../../../infrastructure/in-memory-note.repository';
import { NoteController } from '../note.controller';

const NEW_NOTE_ID = '5b3c1f8e-2d4a-4c6b-9e7f-1a2b3c4d5e6f';
const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');

function storedNote(overrides: Partial<Note> & Pick<Note, 'id' | 'userId'>): Note {
  return { title: 'Rent', body: null, createdAt: CREATED_AT, updatedAt: CREATED_AT, ...overrides };
}

const shoppingBody = { id: NEW_NOTE_ID, title: 'Shopping' };

describe('NoteController', () => {
  let testApp: HttpTestApp;
  let repository: InMemoryNoteRepository;

  beforeEach(async () => {
    repository = new InMemoryNoteRepository();
    testApp = await buildHttpTestApp({
      controllers: [NoteController],
      providers: [CreateNoteUseCase, ListNotesUseCase, DeleteNoteUseCase, { provide: NoteRepository, useValue: repository }],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  it('answers 401 without a session', async () => {
    await testApp.anonymous().get('/api/notes').expect(401);
  });

  describe('GET /api/notes', () => {
    it('answers 200 with only the signed-in user notes, newest first', async () => {
      await repository.create(storedNote({ id: 'older', userId: 'user-1' }));
      await repository.create(
        storedNote({ id: 'newer', userId: 'user-1', title: 'Food', createdAt: new Date('2026-02-01T00:00:00.000Z') }),
      );
      await repository.create(storedNote({ id: 'foreign', userId: 'user-2' }));
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.get('/api/notes').expect(200);

      expect(response.body).toEqual([
        { id: 'newer', title: 'Food', body: null, createdAt: '2026-02-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
        { id: 'older', title: 'Rent', body: null, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      ]);
    });
  });

  describe('POST /api/notes', () => {
    it('answers 201 and stores the note for the signed-in user', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/notes').send(shoppingBody).expect(201);

      expect(response.body).toMatchObject({ id: NEW_NOTE_ID, title: 'Shopping', body: null });
      expect(await repository.findOwned(NEW_NOTE_ID, 'user-1')).not.toBeNull();
    });

    it('answers 200 with the stored note when the same user retries the id', async () => {
      const agent = await testApp.signedInAs('user-1');
      await agent.post('/api/notes').send(shoppingBody).expect(201);

      const response = await agent.post('/api/notes').send({ ...shoppingBody, title: 'Renamed on retry' }).expect(200);

      expect(response.body.title).toBe('Shopping');
    });

    it('answers 409 when the id belongs to another user', async () => {
      await repository.create(storedNote({ id: NEW_NOTE_ID, userId: 'user-2' }));
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/notes').send(shoppingBody).expect(409);

      expect(response.body.message).toBe('Note id already in use');
    });

    it('answers 422 naming the invalid field', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/notes').send({ ...shoppingBody, title: '' }).expect(422);

      expect(response.body.message).toMatch(/^title: /);
      expect(await repository.findById(NEW_NOTE_ID)).toBeNull();
    });
  });

  describe('DELETE /api/notes/:id', () => {
    it('answers 204 and removes the note', async () => {
      await repository.create(storedNote({ id: NEW_NOTE_ID, userId: 'user-1' }));
      const agent = await testApp.signedInAs('user-1');

      await agent.delete(`/api/notes/${NEW_NOTE_ID}`).expect(204);

      expect(await repository.findById(NEW_NOTE_ID)).toBeNull();
    });

    it('answers 404 and keeps the note when it belongs to another user', async () => {
      await repository.create(storedNote({ id: NEW_NOTE_ID, userId: 'user-2' }));
      const agent = await testApp.signedInAs('user-1');

      await agent.delete(`/api/notes/${NEW_NOTE_ID}`).expect(404);

      expect(await repository.findById(NEW_NOTE_ID)).not.toBeNull();
    });

    it('answers 409 and keeps the note while it has comments', async () => {
      await repository.create(storedNote({ id: NEW_NOTE_ID, userId: 'user-1' }));
      repository.addCommentTo(NEW_NOTE_ID);
      const agent = await testApp.signedInAs('user-1');

      await agent.delete(`/api/notes/${NEW_NOTE_ID}`).expect(409);

      expect(await repository.findById(NEW_NOTE_ID)).not.toBeNull();
    });
  });
});
