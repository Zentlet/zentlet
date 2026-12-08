import { Injectable } from '@nestjs/common';

import { GetUserPreferenceUseCase } from '../../../user-preference/application/use-cases/get-user-preference/get-user-preference.use-case';
import { DEFAULT_TIMEZONE } from '../../../user-preference/domain/user-preference';
import { UserTimezonePort } from '../../domain/user-timezone.port';

@Injectable()
export class UserPreferenceTimezoneAdapter extends UserTimezonePort {
  constructor(private readonly getUserPreference: GetUserPreferenceUseCase) {
    super();
  }

  async timezoneOf(userId: string): Promise<string> {
    const preference = await this.getUserPreference.execute({ userId });
    return preference?.timezone ?? DEFAULT_TIMEZONE;
  }
}
