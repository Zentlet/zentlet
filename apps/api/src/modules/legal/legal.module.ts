import { Module } from '@nestjs/common';

import { RecordCookieConsentUseCase } from './application/use-cases/record-cookie-consent/record-cookie-consent.use-case';
import { SyncCookieConsentUseCase } from './application/use-cases/sync-cookie-consent/sync-cookie-consent.use-case';
import { CookieConsentRepository } from './domain/cookie-consent.repository';
import { PrismaCookieConsentRepository } from './infrastructure/prisma-cookie-consent.repository';
import { CookieConsentController } from './presentation/http/cookie-consent.controller';

@Module({
  controllers: [CookieConsentController],
  providers: [
    RecordCookieConsentUseCase,
    SyncCookieConsentUseCase,
    { provide: CookieConsentRepository, useClass: PrismaCookieConsentRepository },
  ],
})
export class LegalModule {}
