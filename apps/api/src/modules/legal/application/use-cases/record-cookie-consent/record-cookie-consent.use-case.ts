import { Injectable } from '@nestjs/common';

import { type CookieConsent, USER_AGENT_MAX_LENGTH } from '../../../domain/cookie-consent';
import { CookieConsentRepository } from '../../../domain/cookie-consent.repository';
import type { RecordCookieConsentInput } from './record-cookie-consent.input';

@Injectable()
export class RecordCookieConsentUseCase {
  constructor(private readonly cookieConsentRepository: CookieConsentRepository) {}

  async execute(input: RecordCookieConsentInput): Promise<CookieConsent> {
    const consent = await this.cookieConsentRepository.insert({
      visitorId: input.visitorId,
      userId: input.userId,
      granted: input.granted,
      policyVersion: input.policyVersion,
      source: input.source,
      userAgent: input.userAgent?.slice(0, USER_AGENT_MAX_LENGTH) || null,
    });

    if (input.userId) {
      await this.cookieConsentRepository.claimUnownedConsentsOfVisitor(input.visitorId, input.userId);
    }

    return consent;
  }
}
