import { Injectable } from '@nestjs/common';

import { KvService } from '../../../../../shared/infrastructure/kv/kv.service';
import { enabledFeatureSlugs } from '../../../domain/feature/resolve-feature';
import type { UserFeatureOverrides } from '../../../domain/user-feature/user-feature';
import { UserFeatureRepository } from '../../../domain/user-feature/user-feature.repository';
import { USER_OVERRIDES_TTL_SECONDS, userOverridesKey } from '../../feature-flag-cache.keys';
import { FeatureFlagDefinitions } from '../../feature-flag-definitions';
import type { GetEnabledFeatureFlagsInput } from './get-enabled-feature-flags.input';
import type { GetEnabledFeatureFlagsOutput } from './get-enabled-feature-flags.output';

@Injectable()
export class GetEnabledFeatureFlagsUseCase {
  constructor(
    private readonly featureFlagDefinitions: FeatureFlagDefinitions,
    private readonly userFeatureRepository: UserFeatureRepository,
    private readonly kv: KvService,
  ) {}

  async execute({ userId }: GetEnabledFeatureFlagsInput): Promise<GetEnabledFeatureFlagsOutput> {
    const [definitions, overrides] = await Promise.all([this.featureFlagDefinitions.load(), this.overrides(userId)]);
    return { enabledSlugs: enabledFeatureSlugs(definitions, userId, overrides) };
  }

  private async overrides(userId: string): Promise<UserFeatureOverrides> {
    const key = userOverridesKey(userId);
    const cached = await this.kv.withStore((store) => store.get(key));
    if (cached !== null) {
      return JSON.parse(cached) as UserFeatureOverrides;
    }

    const overrides = await this.userFeatureRepository.findOverrides(userId);
    await this.kv.withStore((store) => store.set(key, JSON.stringify(overrides), USER_OVERRIDES_TTL_SECONDS));
    return overrides;
  }
}
