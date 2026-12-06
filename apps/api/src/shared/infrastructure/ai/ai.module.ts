import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiService } from './ai.service';
import { ObjectGenerator } from './object-generator';
import { GoogleObjectGenerator } from './google-object-generator';

const PROVIDERS: Record<string, (config: ConfigService) => ObjectGenerator | null> = {
  google: (config) => {
    const apiKey = config.get<string>('GOOGLE_GENERATIVE_AI_API_KEY');
    return apiKey ? new GoogleObjectGenerator(apiKey) : null;
  },
};

@Global()
@Module({
  providers: [
    {
      provide: ObjectGenerator,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => PROVIDERS[config.get('AI_PROVIDER', 'google')]?.(config) ?? null,
    },
    AiService,
  ],
  exports: [AiService],
})
export class AiModule {}
