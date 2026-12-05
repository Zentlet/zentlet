import type { BillingProvider } from './billing-provider';

export abstract class BillingProviderRegistry {
  abstract current(): BillingProvider;
  abstract get(name: string): BillingProvider;
  abstract isKnown(name: string): boolean;
}
