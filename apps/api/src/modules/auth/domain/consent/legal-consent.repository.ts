export const LEGAL_DOCUMENTS = ['terms', 'privacy'] as const;

export abstract class LegalConsentRepository {
  abstract recordIdempotently(userId: string, version: string): Promise<void>;
}
