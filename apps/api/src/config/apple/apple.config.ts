import { registerAs } from '@nestjs/config';
import { z } from 'zod';
import { validateConfig } from '../validate-config';
import type { AppleConfig } from './apple-config.type';

const environmentSchema = z.object({
  APPLE_BUNDLE_ID: z.string().min(1),
});

export function getAppleConfig(): AppleConfig {
  const env = validateConfig(process.env, environmentSchema);
  return { bundleId: env.APPLE_BUNDLE_ID };
}

export default registerAs<AppleConfig>('apple', getAppleConfig);
