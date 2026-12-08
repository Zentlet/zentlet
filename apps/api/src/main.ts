import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule, ObserveInstrument } from './app.module';
import appConfig from './config/app/app.config';
import { buildCorsOptions } from './cors-options';
import { registerJsonBodyParsers } from './shared/presentation/http/json-body-limits';
import appleConfig from './config/apple/apple.config';
import { withAppleOrigin } from './modules/auth/apple-trusted-origin';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
    rawBody: true,
  });
  registerJsonBodyParsers(app);
  app.useSecurityHeaders();
  const config = app.get(appConfig.KEY);
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  // The rate limits key on the client address: behind a proxy it must come from X-Forwarded-For,
  // trusting exactly the hops we operate (`true` would let clients spoof it).
  if (config.trustProxyHops > 0) {
    app
      .getHttpAdapter()
      .getInstance()
      .set('trust proxy', config.trustProxyHops);
  }
  app.enableCors(buildCorsOptions(config));
  const appleWebEnabled = Boolean(app.get(appleConfig.KEY).web);
  app.enableCsrfProtection({
    trustedOrigins: withAppleOrigin(config.trustedOrigins, appleWebEnabled),
  });
  await app.listen(config.port);
}
void bootstrap();
