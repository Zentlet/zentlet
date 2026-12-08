export type DeletedCounts = {
  usageLimits: number;
  authRateLimits: number;
  sessions: number;
  verifications: number;
  notifications: number;
  inboxItems: number;
  whatsappMessages: number;
  whatsappLinkCodes: number;
};

export type RunCleanupOutput = {
  deleted: DeletedCounts;
  usersWithoutConsent: number;
};
