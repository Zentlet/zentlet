import type { Feature } from '../../../domain/feature/feature';
import type { FeatureFlagError } from '../../../domain/feature-flag.errors';

export type SetFeatureFlagOutput = { flag: Feature } | { error: FeatureFlagError };
