import { Injectable } from '@nestjs/common';

import { KvService } from '../../../../../shared/infrastructure/kv/kv.service';
import { FeatureRepository } from '../../../domain/feature/feature.repository';
import { fail } from '../../../domain/feature-flag.errors';
import { isValidRollout } from '../../../domain/feature/resolve-feature';
import { DEFINITIONS_KEY, usageMarkKey } from '../../feature-flag-cache.keys';
import type { SetFeatureFlagInput } from './set-feature-flag.input';
import type { SetFeatureFlagOutput } from './set-feature-flag.output';

@Injectable()
export class SetFeatureFlagUseCase {
  constructor(
    private readonly featureRepository: FeatureRepository,
    private readonly kv: KvService,
  ) {}

  async execute({ slug, actor, enabled, rollout, description }: SetFeatureFlagInput): Promise<SetFeatureFlagOutput> {
    if (rollout !== undefined && !isValidRollout(rollout)) {
      return fail('invalid_rollout');
    }

    const updated = await this.featureRepository.update(slug, { enabled, rollout, description }, actor);
    if (!updated) {
      return fail('flag_not_found');
    }

    await this.kv.withStore((store) => store.delete(DEFINITIONS_KEY, usageMarkKey(slug)));
    return { flag: updated };
  }
}
