export abstract class AccountCurrencyPort {
  abstract currencyOf(userId: string): Promise<string>;
}
