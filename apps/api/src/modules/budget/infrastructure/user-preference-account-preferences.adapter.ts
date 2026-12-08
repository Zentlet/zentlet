import { Injectable } from '@nestjs/common';

import { GetUserPreferenceUseCase } from '../../user-preference/application/use-cases/get-user-preference/get-user-preference.use-case';
import { DEFAULT_CURRENCY, DEFAULT_TIMEZONE } from '../../user-preference/domain/user-preference';
import { AccountPreferencesPort, type BudgetAccountPreferences } from '../domain/account-preferences.port';

@Injectable()
export class UserPreferenceAccountPreferencesAdapter extends AccountPreferencesPort {
  constructor(private readonly getUserPreference: GetUserPreferenceUseCase) {
    super();
  }

  async find(userId: string): Promise<BudgetAccountPreferences> {
    const preference = await this.getUserPreference.execute({ userId });
    return {
      currency: preference?.currency ?? DEFAULT_CURRENCY,
      timezone: preference?.timezone ?? DEFAULT_TIMEZONE,
    };
  }
}
