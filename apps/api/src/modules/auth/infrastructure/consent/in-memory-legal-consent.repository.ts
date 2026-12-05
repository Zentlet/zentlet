import { Injectable } from '@nestjs/common';
import {
  LEGAL_DOCUMENTS,
  LegalConsentRepository,
} from '../../domain/consent/legal-consent.repository';

@Injectable()
export class InMemoryLegalConsentRepository extends LegalConsentRepository {
  readonly rows: { userId: string; document: string; version: string }[] = [];
  failWith: Error | null = null;

  async recordIdempotently(userId: string, version: string): Promise<void> {
    if (this.failWith) {
      throw this.failWith;
    }
    for (const document of LEGAL_DOCUMENTS) {
      const known = this.rows.some(
        (row) =>
          row.userId === userId &&
          row.document === document &&
          row.version === version,
      );
      if (!known) {
        this.rows.push({ userId, document, version });
      }
    }
  }
}
