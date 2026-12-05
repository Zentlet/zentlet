import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module';
import appConfig from './config/app/app.config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
  const config = app.get(appConfig.KEY);
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  // The rate limits key on the client address: behind a proxy it must come from X-Forwarded-For,
  // trusting exactly the hops we operate (`true` would let clients spoof it).
  if (config.trustProxyHops > 0)
    app
      .getHttpAdapter()
      .getInstance()
      .set('trust proxy', config.trustProxyHops);
  app.enableCsrfProtection({ trustedOrigins: config.trustedOrigins });
  await app.listen(config.port);
}
void bootstrap();
