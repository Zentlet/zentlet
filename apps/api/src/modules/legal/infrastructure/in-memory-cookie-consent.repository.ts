import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';

import type { CookieConsent, NewCookieConsent } from '../domain/cookie-consent';
import { CookieConsentRepository } from '../domain/cookie-consent.repository';

@Injectable()
export class InMemoryCookieConsentRepository extends CookieConsentRepository {
  private readonly consentsInInsertionOrder: CookieConsent[] = [];

  all(): CookieConsent[] {
    return this.consentsInInsertionOrder.map((consent) => ({ ...consent }));
  }

  async insert(consent: NewCookieConsent): Promise<CookieConsent> {
    const stored: CookieConsent = { ...consent, id: randomUUID(), createdAt: new Date() };
    this.consentsInInsertionOrder.push(stored);
    return { ...stored };
  }

  async claimUnownedConsentsOfVisitor(visitorId: string, userId: string): Promise<void> {
    for (const consent of this.consentsInInsertionOrder) {
      if (consent.visitorId === visitorId && consent.userId === null) {
        consent.userId = userId;
      }
    }
  }

  async findLatestForUser(userId: string): Promise<CookieConsent | null> {
    const newestFirst = this.consentsInInsertionOrder
      .filter((consent) => consent.userId === userId)
      .reverse()
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
    const latest = newestFirst[0];
    return latest ? { ...latest } : null;
  }
}
