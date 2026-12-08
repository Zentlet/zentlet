import { Injectable } from '@nestjs/common';
import type { UserCookieConsent as CookieConsentRow } from '@repo/database';
import { z } from 'zod';

import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import {
  COOKIE_CATEGORIES,
  COOKIE_CONSENT_SOURCES,
  type CookieCategory,
  type CookieConsent,
  type NewCookieConsent,
} from '../domain/cookie-consent';
import { CookieConsentRepository } from '../domain/cookie-consent.repository';

const storedSourceOrBanner = z.enum(COOKIE_CONSENT_SOURCES).catch('banner');

function isCookieCategory(value: string): value is CookieCategory {
  return (COOKIE_CATEGORIES as readonly string[]).includes(value);
}

function toDomain(row: CookieConsentRow): CookieConsent {
  return {
    id: row.id,
    visitorId: row.visitorId,
    userId: row.userId,
    granted: row.granted.filter(isCookieCategory),
    policyVersion: row.policyVersion,
    source: storedSourceOrBanner.parse(row.source),
    userAgent: row.userAgent,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class PrismaCookieConsentRepository extends CookieConsentRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async insert(consent: NewCookieConsent): Promise<CookieConsent> {
    const row = await this.prisma.userCookieConsent.create({
      data: {
        visitorId: consent.visitorId,
        userId: consent.userId,
        granted: consent.granted,
        policyVersion: consent.policyVersion,
        source: consent.source,
        userAgent: consent.userAgent,
      },
    });
    return toDomain(row);
  }

  async claimUnownedConsentsOfVisitor(visitorId: string, userId: string): Promise<void> {
    await this.prisma.userCookieConsent.updateMany({ where: { visitorId, userId: null }, data: { userId } });
  }

  async findLatestForUser(userId: string): Promise<CookieConsent | null> {
    const row = await this.prisma.userCookieConsent.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } });
    return row ? toDomain(row) : null;
  }
}
