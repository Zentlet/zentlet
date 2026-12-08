import { Inject, Injectable } from '@nestjs/common';
import { ConfigService, type ConfigType } from '@nestjs/config';

import appConfig from '../../../config/app/app.config';
import { TestPlanGrant } from '../domain/test-plan-grant';

@Injectable()
export class ConfigTestPlanGrant extends TestPlanGrant {
  constructor(
    @Inject(appConfig.KEY) private readonly app: Pick<ConfigType<typeof appConfig>, 'nodeEnv'>,
    private readonly config: ConfigService,
  ) {
    super();
  }

  isEnabled(): boolean {
    return this.app.nodeEnv !== 'production' && this.config.get<string>('BILLING_GRANT_PRO') === 'true';
  }
}
