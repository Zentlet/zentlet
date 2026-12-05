import { Global, Module } from '@nestjs/common';
import { Logger } from '../logger/logger';
import { InProcessBackgroundRunner } from './in-process-background-runner';
import { BackgroundRunner } from './background-runner';

@Global()
@Module({
  providers: [
    {
      provide: BackgroundRunner,
      useFactory: (logger: Logger) => new InProcessBackgroundRunner(logger),
      inject: [Logger],
    },
  ],
  exports: [BackgroundRunner],
})
export class BackgroundModule {}
