import { Module } from '@nestjs/common';

import { GetUserPreferenceUseCase } from './application/use-cases/get-user-preference/get-user-preference.use-case';
import { UpdateUserPreferenceUseCase } from './application/use-cases/update-user-preference/update-user-preference.use-case';
import { UserPreferenceRepository } from './domain/user-preference.repository';
import { PrismaUserPreferenceRepository } from './infrastructure/prisma-user-preference.repository';
import { UserPreferenceController } from './presentation/http/user-preference.controller';

@Module({
  controllers: [UserPreferenceController],
  providers: [
    GetUserPreferenceUseCase,
    UpdateUserPreferenceUseCase,
    { provide: UserPreferenceRepository, useClass: PrismaUserPreferenceRepository },
  ],
  exports: [GetUserPreferenceUseCase, UpdateUserPreferenceUseCase],
})
export class UserPreferenceModule {}
