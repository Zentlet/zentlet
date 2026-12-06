import appleConfig from './apple/apple.config';
import appConfig from './app/app.config';
import databaseConfig from './database/database.config';
import githubConfig from './github/github.config';
import googleConfig from './google/google.config';
import turnstileConfig from './turnstile/turnstile.config';

export const configRegistry = {
  app: appConfig,
  apple: appleConfig,
  database: databaseConfig,
  google: googleConfig,
  github: githubConfig,
  turnstile: turnstileConfig,
};

export const configurations = Object.values(configRegistry);
