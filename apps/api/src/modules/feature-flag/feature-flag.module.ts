import { Module } from '@nestjs/common';

import { FeatureFlagDefinitions } from './application/feature-flag-definitions';
import { AssignUserFeatureOverrideUseCase } from './application/use-cases/assign-user-feature-override/assign-user-feature-override.use-case';
import { GetEnabledFeatureFlagsUseCase } from './application/use-cases/get-enabled-feature-flags/get-enabled-feature-flags.use-case';
import { RemoveUserFeatureOverrideUseCase } from './application/use-cases/remove-user-feature-override/remove-user-feature-override.use-case';
import { ResolveFeatureFlagUseCase } from './application/use-cases/resolve-feature-flag/resolve-feature-flag.use-case';
import { SetFeatureFlagUseCase } from './application/use-cases/set-feature-flag/set-feature-flag.use-case';
import { FeatureRepository } from './domain/feature/feature.repository';
import { UserFeatureRepository } from './domain/user-feature/user-feature.repository';
import { PrismaFeatureRepository } from './infrastructure/feature/prisma-feature.repository';
import { PrismaUserFeatureRepository } from './infrastructure/user-feature/prisma-user-feature.repository';
import { FeatureFlagController } from './presentation/http/feature-flag.controller';

@Module({
  controllers: [FeatureFlagController],
  providers: [
    FeatureFlagDefinitions,
    GetEnabledFeatureFlagsUseCase,
    ResolveFeatureFlagUseCase,
    SetFeatureFlagUseCase,
    AssignUserFeatureOverrideUseCase,
    RemoveUserFeatureOverrideUseCase,
    { provide: FeatureRepository, useClass: PrismaFeatureRepository },
    { provide: UserFeatureRepository, useClass: PrismaUserFeatureRepository },
  ],
  exports: [ResolveFeatureFlagUseCase, SetFeatureFlagUseCase, AssignUserFeatureOverrideUseCase, RemoveUserFeatureOverrideUseCase],
})
export class FeatureFlagModule {}
