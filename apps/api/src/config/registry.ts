import appConfig from './app/app.config';
import appleConfig from './apple/apple.config';
import databaseConfig from './database/database.config';
import googleConfig from './google/google.config';

export const configRegistry = {
  app: appConfig,
  database: databaseConfig,
  apple: appleConfig,
  google: googleConfig,
};

export const configurations = Object.values(configRegistry);
