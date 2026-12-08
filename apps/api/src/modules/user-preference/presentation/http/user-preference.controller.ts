import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Get, Patch, Res } from '@nestjs/common';
import type { Response } from 'express';

import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { GetUserPreferenceUseCase } from '../../application/use-cases/get-user-preference/get-user-preference.use-case';
import { UpdateUserPreferenceUseCase } from '../../application/use-cases/update-user-preference/update-user-preference.use-case';
import {
  type UpdateUserPreferenceBody,
  updateUserPreferenceSchema,
} from './schemas/update-user-preference.schema';
import { toUserPreferenceResponse, type UserPreferenceResponse } from './user-preference.response';

@Controller('api/account/preferences')
export class UserPreferenceController {
  constructor(
    private readonly getUserPreference: GetUserPreferenceUseCase,
    private readonly updateUserPreference: UpdateUserPreferenceUseCase,
  ) {}

  @Get()
  async get(@CurrentUser() user: User, @Res() response: Response): Promise<void> {
    const preference = await this.getUserPreference.execute({ userId: user.id });
    const preferenceOrJsonNullWhenNeverSaved = preference ? toUserPreferenceResponse(preference) : null;
    response.json(preferenceOrJsonNullWhenNeverSaved);
  }

  @Patch()
  async update(
    @CurrentUser() user: User,
    @Body(new UnprocessableEntitySchemaPipe(updateUserPreferenceSchema, 'Invalid body')) body: UpdateUserPreferenceBody,
  ): Promise<UserPreferenceResponse> {
    const preference = await this.updateUserPreference.execute({ userId: user.id, ...body });
    return toUserPreferenceResponse(preference);
  }
}
