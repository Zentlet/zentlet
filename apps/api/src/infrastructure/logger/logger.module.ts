import { Global, Module } from '@nestjs/common';
import { PinoLogger } from './pino-logger';
import { Logger } from './logger';

@Global()
@Module({
  providers: [{ provide: Logger, useClass: PinoLogger }],
  exports: [Logger],
})
export class LoggerModule {}
