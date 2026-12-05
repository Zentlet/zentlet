import { Injectable } from '@nestjs/common';
import type { UserPreference } from '../../../domain/user-preference/user-preference';
import { UserPreferenceRepository } from '../../../domain/user-preference/user-preference.repository';
import type { GetUserPreferenceInput } from './get-user-preference.input';

@Injectable()
export class GetUserPreferenceUseCase {
  constructor(private readonly userPreferenceRepository: UserPreferenceRepository) {}

  async execute(input: GetUserPreferenceInput): Promise<UserPreference | null> {
    return this.userPreferenceRepository.findByUserId(input.userId);
  }
}
