import type { UserFeature, UserFeatureOverrides } from './user-feature';

export abstract class UserFeatureRepository {
  abstract findOverride(userId: string, slug: string): Promise<UserFeature | null>;
  abstract findOverrides(userId: string): Promise<UserFeatureOverrides>;
  abstract assign(userId: string, slug: string, enabled: boolean, actor: string): Promise<UserFeature | 'flag_not_found'>;
  abstract remove(userId: string, slug: string): Promise<void>;
}
