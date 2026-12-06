import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisKeyValueStore } from './redis-key-value-store';
import { KvService } from './kv.service';
import { KeyValueStore } from './key-value-store';

@Global()
@Module({
  providers: [
    {
      provide: KeyValueStore,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const redisUrl = config.get<string>('REDIS_URL');
        return redisUrl ? new RedisKeyValueStore(redisUrl) : null;
      },
    },
    KvService,
  ],
  exports: [KvService],
})
export class KvModule {}
