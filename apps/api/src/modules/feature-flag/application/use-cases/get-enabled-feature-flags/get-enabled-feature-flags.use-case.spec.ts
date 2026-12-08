import { beforeEach, describe, expect, it } from 'vitest';

import { KvService } from '../../../../../shared/infrastructure/kv/kv.service';
import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import type { Feature } from '../../../domain/feature/feature';
import { FakeKeyValueStore } from '../../../infrastructure/fake-key-value-store';
import { InMemoryFeatureRepository } from '../../../infrastructure/feature/in-memory-feature.repository';
import { InMemoryUserFeatureRepository } from '../../../infrastructure/user-feature/in-memory-user-feature.repository';
import { FeatureFlagDefinitions } from '../../feature-flag-definitions';
import { AssignUserFeatureOverrideUseCase } from '../assign-user-feature-override/assign-user-feature-override.use-case';
import { GetEnabledFeatureFlagsUseCase } from './get-enabled-feature-flags.use-case';

const flag = (slug: string, enabled: boolean, rollout: number): Feature => ({
  slug,
  enabled,
  rollout,
  description: null,
  type: 'RELEASE',
  stale: false,
  lastUsedAt: null,
  updatedBy: null,
});

describe('GetEnabledFeatureFlagsUseCase', () => {
  let featureRepository: InMemoryFeatureRepository;
  let userFeatureRepository: InMemoryUserFeatureRepository;
  let kv: KvService;
  let useCase: GetEnabledFeatureFlagsUseCase;

  beforeEach(() => {
    featureRepository = new InMemoryFeatureRepository();
    userFeatureRepository = new InMemoryUserFeatureRepository();
    kv = new KvService(new FakeKeyValueStore(), new FakeLogger());
    useCase = new GetEnabledFeatureFlagsUseCase(new FeatureFlagDefinitions(featureRepository, kv), userFeatureRepository, kv);
  });

  it('serves the user overrides from the cache until an override change forgets them', async () => {
    featureRepository.seed(flag('new-home', true, 0));
    userFeatureRepository.seedFlag('new-home');
    expect(await useCase.execute({ userId: 'u1' })).toEqual({ enabledSlugs: [] });

    await userFeatureRepository.assign('u1', 'new-home', true, 'admin');
    expect(await useCase.execute({ userId: 'u1' })).toEqual({ enabledSlugs: [] });

    await new AssignUserFeatureOverrideUseCase(userFeatureRepository, kv).execute({
      userId: 'u1',
      slug: 'new-home',
      enabled: true,
      actor: 'admin',
    });
    expect(await useCase.execute({ userId: 'u1' })).toEqual({ enabledSlugs: ['new-home'] });
  });

  it('propagates a definitions lookup failure instead of answering an empty list, like apps/web', async () => {
    featureRepository.findAll = async () => {
      throw new Error('database down');
    };

    await expect(useCase.execute({ userId: 'u1' })).rejects.toThrow('database down');
  });
});
