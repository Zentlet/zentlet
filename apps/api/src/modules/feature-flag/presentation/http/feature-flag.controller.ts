import { CurrentUser } from '@nestjs/authentication';
import { Controller, Get, Header } from '@nestjs/common';

import type { User } from '../../../user/domain/user';
import { GetEnabledFeatureFlagsUseCase } from '../../application/use-cases/get-enabled-feature-flags/get-enabled-feature-flags.use-case';

type EnabledFeatureFlagsResponse = { enabled: string[] };

@Controller('api/account/features')
export class FeatureFlagController {
  constructor(private readonly getEnabledFeatureFlags: GetEnabledFeatureFlagsUseCase) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async getEnabled(@CurrentUser() user: User): Promise<EnabledFeatureFlagsResponse> {
    const { enabledSlugs } = await this.getEnabledFeatureFlags.execute({ userId: user.id });
    return { enabled: enabledSlugs };
  }
}
