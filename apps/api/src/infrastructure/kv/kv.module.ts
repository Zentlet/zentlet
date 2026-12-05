import { Global, Module } from '@nestjs/common';
import { RedisKeyValueStore } from './redis-key-value-store';
import { KvService } from './kv.service';
import { KeyValueStore } from './key-value-store';

@Global()
@Module({
  providers: [
    {
      provide: KeyValueStore,
      useFactory: () => (process.env.REDIS_URL ? new RedisKeyValueStore(process.env.REDIS_URL) : null),
    },
    KvService,
  ],
  exports: [KvService],
})
export class KvModule {}
