import { Injectable } from '@nestjs/common';

import { KvService } from '../../../shared/infrastructure/kv/kv.service';
import type { FlagDefinition } from '../domain/feature/feature';
import { FeatureRepository } from '../domain/feature/feature.repository';
import { DEFINITIONS_KEY, DEFINITIONS_TTL_SECONDS } from './feature-flag-cache.keys';

@Injectable()
export class FeatureFlagDefinitions {
  constructor(
    private readonly featureRepository: FeatureRepository,
    private readonly kv: KvService,
  ) {}

  async load(): Promise<FlagDefinition[]> {
    const cached = await this.kv.withStore((store) => store.get(DEFINITIONS_KEY));
    if (cached !== null) {
      return JSON.parse(cached) as FlagDefinition[];
    }

    const definitions = (await this.featureRepository.findAll()).map(
      ({ slug, enabled, rollout }): FlagDefinition => ({ slug, enabled, rollout }),
    );
    await this.kv.withStore((store) => store.set(DEFINITIONS_KEY, JSON.stringify(definitions), DEFINITIONS_TTL_SECONDS));
    return definitions;
  }
}
