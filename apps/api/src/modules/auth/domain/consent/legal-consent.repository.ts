export const LEGAL_DOCUMENTS = ['terms', 'privacy'] as const;

export abstract class LegalConsentRepository {
  /** Idempotent: accepting the same version of the same document twice leaves one row. */
  abstract record(userId: string, version: string): Promise<void>;
}
