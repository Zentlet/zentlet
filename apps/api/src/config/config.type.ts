import type { ConfigType } from '@nestjs/config';
import type { configRegistry } from './registry';

export type GlobalConfig = {
  [Namespace in keyof typeof configRegistry]: ConfigType<(typeof configRegistry)[Namespace]>;
};
