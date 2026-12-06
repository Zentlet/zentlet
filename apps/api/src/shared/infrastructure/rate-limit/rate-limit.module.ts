import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule, seconds } from '@nestjs/throttler';

import { KvService } from '../kv/kv.service';
import { KvThrottlerStorage } from './kv-throttler-storage';
import { RateLimitService } from './rate-limit.service';

const GLOBAL_RATE_LIMIT = 100;
const GLOBAL_RATE_WINDOW_SECONDS = seconds(60);

@Global()
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [KvService],
      useFactory: (kv: KvService) => ({
        throttlers: [{ ttl: GLOBAL_RATE_WINDOW_SECONDS, limit: GLOBAL_RATE_LIMIT }],
        storage: new KvThrottlerStorage(kv),
      }),
    }),
  ],
  providers: [
    RateLimitService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
  exports: [RateLimitService],
})
export class RateLimitModule {}
