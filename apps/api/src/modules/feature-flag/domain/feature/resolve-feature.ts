import type { UserFeatureOverrides } from '../user-feature/user-feature';
import type { FlagDefinition } from './feature';

const BUCKETS = 100;
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

const USAGE_THROTTLE_MS = 24 * 60 * 60 * 1000;

export function rolloutBucket(slug: string, userId: string): number {
  let hash = FNV_OFFSET;
  for (const char of `${slug}:${userId}`) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash % BUCKETS;
}

function hasExplicitOverride(override: boolean | null): override is boolean {
  return override !== null;
}

export function resolveFeatureFlag(definition: FlagDefinition, userId: string, override: boolean | null): boolean {
  if (!definition.enabled) {
    return false;
  }
  if (hasExplicitOverride(override)) {
    return override;
  }
  return rolloutBucket(definition.slug, userId) < definition.rollout;
}

export function enabledFeatureSlugs(
  definitions: FlagDefinition[],
  userId: string,
  overrides: UserFeatureOverrides,
): string[] {
  return definitions
    .filter((definition) => resolveFeatureFlag(definition, userId, overrides[definition.slug] ?? null))
    .map(({ slug }) => slug)
    .sort();
}

export const isValidRollout = (value: number): boolean => Number.isInteger(value) && value >= 0 && value <= BUCKETS;

export const usageCutoff = (now: Date): Date => new Date(now.getTime() - USAGE_THROTTLE_MS);
