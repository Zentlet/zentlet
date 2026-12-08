import { AccountPreferencesPort, type BudgetAccountPreferences } from '../domain/account-preferences.port';

const DEFAULT_PREFERENCES: BudgetAccountPreferences = { currency: 'PEN', timezone: 'America/Lima' };

export class InMemoryAccountPreferencesAdapter extends AccountPreferencesPort {
  private readonly preferencesByUserId = new Map<string, BudgetAccountPreferences>();

  async find(userId: string): Promise<BudgetAccountPreferences> {
    return this.preferencesByUserId.get(userId) ?? DEFAULT_PREFERENCES;
  }

  seed(userId: string, preferences: BudgetAccountPreferences): void {
    this.preferencesByUserId.set(userId, preferences);
  }
}
