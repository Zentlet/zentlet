import { registerAs } from '@nestjs/config';
import { z } from 'zod';
import { validateConfig } from '../validate-config';
import type { GitHubConfig } from './github-config.type';

const environmentSchema = z
  .object({
    GITHUB_CLIENT_ID: z.string().trim().min(1).optional(),
    GITHUB_CLIENT_SECRET: z.string().trim().min(1).optional(),
  })
  .refine(
    (env) =>
      Boolean(env.GITHUB_CLIENT_ID) === Boolean(env.GITHUB_CLIENT_SECRET),
    {
      message: 'GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be set together',
      path: ['GITHUB_CLIENT_ID'],
    },
  );

export function getGitHubConfig(): GitHubConfig {
  const env = validateConfig(process.env, environmentSchema);
  return {
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
  };
}

export default registerAs<GitHubConfig>('github', getGitHubConfig);
