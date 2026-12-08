import { Injectable } from '@nestjs/common';

import type { CookieConsent } from '../../../domain/cookie-consent';
import { CookieConsentRepository } from '../../../domain/cookie-consent.repository';
import type { SyncCookieConsentInput } from './sync-cookie-consent.input';

@Injectable()
export class SyncCookieConsentUseCase {
  constructor(private readonly cookieConsentRepository: CookieConsentRepository) {}

  async execute(input: SyncCookieConsentInput): Promise<CookieConsent | null> {
    await this.cookieConsentRepository.claimUnownedConsentsOfVisitor(input.visitorId, input.userId);
    return this.cookieConsentRepository.findLatestForUser(input.userId);
  }
}
