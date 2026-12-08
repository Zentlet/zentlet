import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';

import type { AppConfig } from '../../../config/app/app-config.type';
import { ConfigTestPlanGrant } from './config-test-plan-grant';

const grantFor = (nodeEnv: AppConfig['nodeEnv'], billingGrantPro: string | undefined) =>
  new ConfigTestPlanGrant(
    { nodeEnv },
    new ConfigService(billingGrantPro === undefined ? {} : { BILLING_GRANT_PRO: billingGrantPro }),
  );

describe('ConfigTestPlanGrant', () => {
  it('is enabled outside production when BILLING_GRANT_PRO is "true"', () => {
    expect(grantFor('development', 'true').isEnabled()).toBe(true);
  });

  it('is never enabled in production', () => {
    expect(grantFor('production', 'true').isEnabled()).toBe(false);
  });

  it('is disabled unless BILLING_GRANT_PRO is exactly "true"', () => {
    expect(grantFor('development', undefined).isEnabled()).toBe(false);
    expect(grantFor('development', '1').isEnabled()).toBe(false);
  });
});
