export type BudgetAccountPreferences = {
  currency: string;
  timezone: string;
};

export abstract class AccountPreferencesPort {
  abstract find(userId: string): Promise<BudgetAccountPreferences>;
}
