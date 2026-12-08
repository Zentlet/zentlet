import { beforeEach, describe, expect, it } from 'vitest';
import { KvService } from '../../../../../shared/infrastructure/kv/kv.service';
import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import { FakeKeyValueStore } from '../../../infrastructure/fake-key-value-store';
import { InMemoryUserFeatureRepository } from '../../../infrastructure/user-feature/in-memory-user-feature.repository';
import { userOverridesKey } from '../../feature-flag-cache.keys';
import { AssignUserFeatureOverrideUseCase } from './assign-user-feature-override.use-case';

describe('AssignUserFeatureOverrideUseCase', () => {
  let userFeatureRepository: InMemoryUserFeatureRepository;
  let useCase: AssignUserFeatureOverrideUseCase;

  beforeEach(() => {
    userFeatureRepository = new InMemoryUserFeatureRepository();
    useCase = new AssignUserFeatureOverrideUseCase(userFeatureRepository, new KvService(null, new FakeLogger()));
  });

  it('reports a missing flag', async () => {
    expect(await useCase.execute({ userId: 'u1', slug: 'missing', enabled: true, actor: 'admin' })).toEqual({
      error: 'flag_not_found',
    });
  });

  it('assigns an override for a known flag', async () => {
    userFeatureRepository.seedFlag('new-home');

    const result = await useCase.execute({ userId: 'u1', slug: 'new-home', enabled: true, actor: 'admin' });

    expect(result).toEqual({
      override: expect.objectContaining({ userId: 'u1', featureId: 'new-home', enabled: true, assignedBy: 'admin' }),
    });
    expect(await userFeatureRepository.findOverride('u1', 'new-home')).toMatchObject({ enabled: true });
  });

  it("forgets the user's cached override list so the enabled flags reflect the new override", async () => {
    userFeatureRepository.seedFlag('new-home');
    const store = new FakeKeyValueStore();
    await store.set(userOverridesKey('u1'), '{}', 30);
    const cachingUseCase = new AssignUserFeatureOverrideUseCase(userFeatureRepository, new KvService(store, new FakeLogger()));

    await cachingUseCase.execute({ userId: 'u1', slug: 'new-home', enabled: true, actor: 'admin' });

    expect(await store.get(userOverridesKey('u1'))).toBeNull();
  });
});
