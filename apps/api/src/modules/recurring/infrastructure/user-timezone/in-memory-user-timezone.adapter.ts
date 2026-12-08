import { Injectable } from '@nestjs/common';

import { UserTimezonePort } from '../../domain/user-timezone.port';

const TIMEZONE_OF_USERS_WITHOUT_ONE = 'UTC';

@Injectable()
export class InMemoryUserTimezoneAdapter extends UserTimezonePort {
  private readonly timezones = new Map<string, string>();

  async timezoneOf(userId: string): Promise<string> {
    return this.timezones.get(userId) ?? TIMEZONE_OF_USERS_WITHOUT_ONE;
  }

  seedTimezone(userId: string, timezone: string): void {
    this.timezones.set(userId, timezone);
  }
}
