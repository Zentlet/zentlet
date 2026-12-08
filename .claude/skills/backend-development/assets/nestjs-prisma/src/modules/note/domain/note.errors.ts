export class NoteNotFoundError extends Error {
  constructor(id: string) {
    super(`Note "${id}" was not found or is not owned by this user`);
    this.name = 'NoteNotFoundError';
  }
}

export class NoteIdTakenError extends Error {
  constructor(id: string) {
    super(`Note id "${id}" already belongs to another user`);
    this.name = 'NoteIdTakenError';
  }
}

export class NoteLimitReachedError extends Error {
  constructor(maxNotesPerUser: number) {
    super(`A user can own at most ${maxNotesPerUser} notes`);
    this.name = 'NoteLimitReachedError';
  }
}

export class NoteHasCommentsError extends Error {
  constructor(id: string) {
    super(`Note "${id}" still has comments`);
    this.name = 'NoteHasCommentsError';
  }
}
