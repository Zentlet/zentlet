export abstract class WhatsappLinkCodeRepository {
  abstract saveReplacingUserCode(userId: string, codeHash: string, expiresAt: Date): Promise<void>;
  abstract deleteReturningUnexpiredOwner(codeHash: string, now: Date): Promise<string | null>;
}
