import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { BillingProviderError, type BillingProvider } from '../domain/billing-provider/billing-provider';
import { BillingProviderRegistry } from '../domain/billing-provider/billing-provider-registry';
import { MercadoPagoProvider } from './mercadopago/mercadopago.provider';

const DEFAULT_PROVIDER = 'mercadopago';

@Injectable()
export class DefaultBillingProviderRegistry extends BillingProviderRegistry {
  private readonly providers: Map<string, BillingProvider>;

  constructor(mercadoPagoProvider: MercadoPagoProvider, private readonly config: ConfigService) {
    super();
    this.providers = new Map([[mercadoPagoProvider.name, mercadoPagoProvider]]);
  }

  current(): BillingProvider {
    return this.get(this.config.get('BILLING_PROVIDER', DEFAULT_PROVIDER));
  }

  get(name: string): BillingProvider {
    const provider = this.providers.get(name);
    if (!provider) {
      throw new BillingProviderError(`Unknown billing provider: ${name}`, 500);
    }
    return provider;
  }

  isKnown(name: string): boolean {
    return this.providers.has(name);
  }
}
