import type { AccountExportData } from './account-export';

export abstract class AccountExportRepository {
  abstract findByUserId(userId: string): Promise<AccountExportData>;
}
