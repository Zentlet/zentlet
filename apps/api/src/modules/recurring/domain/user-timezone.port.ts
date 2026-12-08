export abstract class UserTimezonePort {
  abstract timezoneOf(userId: string): Promise<string>;
}
