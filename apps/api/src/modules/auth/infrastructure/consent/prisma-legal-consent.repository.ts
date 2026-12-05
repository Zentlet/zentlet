import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  LEGAL_DOCUMENTS,
  LegalConsentRepository,
} from '../../domain/consent/legal-consent.repository';

@Injectable()
export class PrismaLegalConsentRepository extends LegalConsentRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async recordIdempotently(userId: string, version: string): Promise<void> {
    await this.prisma.userConsent.createMany({
      data: LEGAL_DOCUMENTS.map((document) => ({ userId, document, version })),
      skipDuplicates: true,
    });
  }
}
