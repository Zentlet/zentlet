import { Injectable } from '@nestjs/common';

import { KvService } from '../../../../../shared/infrastructure/kv/kv.service';
import { fail } from '../../../domain/feature-flag.errors';
import { UserFeatureRepository } from '../../../domain/user-feature/user-feature.repository';
import { userOverrideKey, userOverridesKey } from '../../feature-flag-cache.keys';
import type { AssignUserFeatureOverrideInput } from './assign-user-feature-override.input';
import type { AssignUserFeatureOverrideOutput } from './assign-user-feature-override.output';

@Injectable()
export class AssignUserFeatureOverrideUseCase {
  constructor(
    private readonly userFeatureRepository: UserFeatureRepository,
    private readonly kv: KvService,
  ) {}

  async execute({ userId, slug, enabled, actor }: AssignUserFeatureOverrideInput): Promise<AssignUserFeatureOverrideOutput> {
    const assigned = await this.userFeatureRepository.assign(userId, slug, enabled, actor);
    if (assigned === 'flag_not_found') {
      return fail('flag_not_found');
    }

    await this.kv.withStore((store) => store.delete(userOverrideKey(userId, slug), userOverridesKey(userId)));
    return { override: assigned };
  }
}
