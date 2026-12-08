import { Injectable } from '@nestjs/common';

import { ResolveFeatureFlagUseCase } from '../../../feature-flag/application/use-cases/resolve-feature-flag/resolve-feature-flag.use-case';
import { channelFlag } from '../../application/rules/notification-channels.rules';
import { NotificationChannelFlags } from '../../domain/notification-channel/notification-channel-flags';

@Injectable()
export class FeatureFlagNotificationChannelFlags extends NotificationChannelFlags {
  constructor(private readonly resolveFeatureFlag: ResolveFeatureFlagUseCase) {
    super();
  }

  async isEnabled(userId: string, channel: string): Promise<boolean> {
    const { enabled } = await this.resolveFeatureFlag.execute({ userId, slug: channelFlag(channel) });
    return enabled;
  }
}
