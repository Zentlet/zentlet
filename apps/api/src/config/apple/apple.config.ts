import { registerAs } from '@nestjs/config';
import { z } from 'zod';
import { validateConfig } from '../validate-config';
import type { AppleConfig } from './apple-config.type';

const WEB_VARIABLES = [
  'APPLE_SERVICE_ID',
  'APPLE_TEAM_ID',
  'APPLE_KEY_ID',
  'APPLE_PRIVATE_KEY',
] as const;

const optionalText = z.string().trim().min(1).optional();

const environmentSchema = z
  .object({
    APPLE_BUNDLE_ID: optionalText,
    APPLE_SERVICE_ID: optionalText,
    APPLE_TEAM_ID: optionalText,
    APPLE_KEY_ID: optionalText,
    APPLE_PRIVATE_KEY: optionalText,
  })
  .refine(
    (env) => {
      const configured = WEB_VARIABLES.filter((name) => Boolean(env[name]));
      return (
        configured.length === 0 || configured.length === WEB_VARIABLES.length
      );
    },
    {
      message: `${WEB_VARIABLES.join(', ')} must be set together`,
      path: ['APPLE_SERVICE_ID'],
    },
  );

export function getAppleConfig(): AppleConfig {
  const env = validateConfig(process.env, environmentSchema);
  const web =
    env.APPLE_SERVICE_ID &&
    env.APPLE_TEAM_ID &&
    env.APPLE_KEY_ID &&
    env.APPLE_PRIVATE_KEY
      ? {
          serviceId: env.APPLE_SERVICE_ID,
          teamId: env.APPLE_TEAM_ID,
          keyId: env.APPLE_KEY_ID,
          privateKey: env.APPLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        }
      : undefined;

  return { bundleId: env.APPLE_BUNDLE_ID, web };
}

export default registerAs<AppleConfig>('apple', getAppleConfig);
