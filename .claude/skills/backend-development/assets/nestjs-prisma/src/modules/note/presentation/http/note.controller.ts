import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';

import { type AuthenticatedUser, CurrentUser } from '../../../../shared/presentation/http/current-user.decorator';
import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import { CreateNoteUseCase } from '../../application/use-cases/create-note/create-note.use-case';
import { DeleteNoteUseCase } from '../../application/use-cases/delete-note/delete-note.use-case';
import { ListNotesUseCase } from '../../application/use-cases/list-notes/list-notes.use-case';
import { rethrowAsNoteHttpException } from './note-http-errors';
import { type NoteResponse, toNoteResponse } from './note.response';
import { type CreateNoteBody, createNoteSchema } from './schemas/note.schema';

@Controller('api/notes')
export class NoteController {
  constructor(
    private readonly listNotes: ListNotesUseCase,
    private readonly createNote: CreateNoteUseCase,
    private readonly deleteNote: DeleteNoteUseCase,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser): Promise<NoteResponse[]> {
    const notes = await this.listNotes.execute({ userId: user.id });
    return notes.map(toNoteResponse);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new UnprocessableEntitySchemaPipe(createNoteSchema, 'Invalid body')) body: CreateNoteBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<NoteResponse> {
    const { note, created } = await this.createNote
      .execute({ ...body, userId: user.id })
      .catch(rethrowAsNoteHttpException);
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return toNoteResponse(note);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<void> {
    await this.deleteNote.execute({ id, userId: user.id }).catch(rethrowAsNoteHttpException);
  }
}
