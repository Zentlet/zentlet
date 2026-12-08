import { Module } from '@nestjs/common';

import { CreateNoteUseCase } from './application/use-cases/create-note/create-note.use-case';
import { DeleteNoteUseCase } from './application/use-cases/delete-note/delete-note.use-case';
import { ListNotesUseCase } from './application/use-cases/list-notes/list-notes.use-case';
import { NoteRepository } from './domain/note.repository';
import { PrismaNoteRepository } from './infrastructure/prisma-note.repository';
import { NoteController } from './presentation/http/note.controller';

@Module({
  controllers: [NoteController],
  providers: [
    CreateNoteUseCase,
    ListNotesUseCase,
    DeleteNoteUseCase,
    { provide: NoteRepository, useClass: PrismaNoteRepository },
  ],
  exports: [ListNotesUseCase],
})
export class NoteModule {}
