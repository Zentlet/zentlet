import type { UserFeature } from '../../../domain/user-feature/user-feature';
import type { FeatureFlagError } from '../../../domain/feature-flag.errors';

export type AssignUserFeatureOverrideOutput = { override: UserFeature } | { error: FeatureFlagError };
