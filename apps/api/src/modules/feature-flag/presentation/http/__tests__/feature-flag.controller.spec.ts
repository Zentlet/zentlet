import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { KvService } from '../../../../../shared/infrastructure/kv/kv.service';
import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { FeatureFlagDefinitions } from '../../../application/feature-flag-definitions';
import { GetEnabledFeatureFlagsUseCase } from '../../../application/use-cases/get-enabled-feature-flags/get-enabled-feature-flags.use-case';
import type { Feature } from '../../../domain/feature/feature';
import { FeatureRepository } from '../../../domain/feature/feature.repository';
import { UserFeatureRepository } from '../../../domain/user-feature/user-feature.repository';
import { InMemoryFeatureRepository } from '../../../infrastructure/feature/in-memory-feature.repository';
import { InMemoryUserFeatureRepository } from '../../../infrastructure/user-feature/in-memory-user-feature.repository';
import { FeatureFlagController } from '../feature-flag.controller';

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

describe('FeatureFlagController', () => {
  let testApp: HttpTestApp;
  let features: InMemoryFeatureRepository;
  let userFeatures: InMemoryUserFeatureRepository;

  const seedFlag = (feature: Feature): void => {
    features.seed(feature);
    userFeatures.seedFlag(feature.slug);
  };

  beforeEach(async () => {
    features = new InMemoryFeatureRepository();
    userFeatures = new InMemoryUserFeatureRepository();
    testApp = await buildHttpTestApp({
      controllers: [FeatureFlagController],
      providers: [
        GetEnabledFeatureFlagsUseCase,
        FeatureFlagDefinitions,
        { provide: FeatureRepository, useValue: features },
        { provide: UserFeatureRepository, useValue: userFeatures },
        { provide: KvService, useValue: new KvService(null, new FakeLogger()) },
      ],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('GET /api/account/features', () => {
    it('rejects a request without a session with 401', async () => {
      const response = await request(testApp.app.getHttpServer()).get('/api/account/features').expect(401);

      expect(response.body).toMatchObject({ message: 'Unauthorized' });
    });

    it('answers 200 with an empty list when no flag exists', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.get('/api/account/features').expect(200);

      expect(response.body).toEqual({ enabled: [] });
    });

    it('lists the flags on for the signed-in user, sorted, with the private no-store cache header like apps/web', async () => {
      seedFlag(flag('override-granted', true, 0));
      seedFlag(flag('override-revoked', true, 100));
      seedFlag(flag('kill-switched', false, 100));
      seedFlag(flag('insights', true, 70));
      seedFlag(flag('new-home', true, 5));
      seedFlag(flag('everyone', true, 100));
      await userFeatures.assign('user-1', 'override-granted', true, 'admin');
      await userFeatures.assign('user-1', 'override-revoked', false, 'admin');
      await userFeatures.assign('user-1', 'kill-switched', true, 'admin');
      await userFeatures.assign('user-2', 'everyone', false, 'admin');
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.get('/api/account/features').expect(200);

      expect(response.body).toEqual({ enabled: ['everyone', 'insights', 'override-granted'] });
      expect(response.headers['cache-control']).toBe('private, no-store');
    });
  });
});
