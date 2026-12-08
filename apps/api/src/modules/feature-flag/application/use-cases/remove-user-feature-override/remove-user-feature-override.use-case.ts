import { Injectable } from '@nestjs/common';

import { KvService } from '../../../../../shared/infrastructure/kv/kv.service';
import { UserFeatureRepository } from '../../../domain/user-feature/user-feature.repository';
import { userOverrideKey, userOverridesKey } from '../../feature-flag-cache.keys';
import type { RemoveUserFeatureOverrideInput } from './remove-user-feature-override.input';
import type { RemoveUserFeatureOverrideOutput } from './remove-user-feature-override.output';

@Injectable()
export class RemoveUserFeatureOverrideUseCase {
  constructor(
    private readonly userFeatureRepository: UserFeatureRepository,
    private readonly kv: KvService,
  ) {}

  async execute({ userId, slug }: RemoveUserFeatureOverrideInput): Promise<RemoveUserFeatureOverrideOutput> {
    await this.userFeatureRepository.remove(userId, slug);
    await this.kv.withStore((store) => store.delete(userOverrideKey(userId, slug), userOverridesKey(userId)));
    return { ok: true };
  }
}
