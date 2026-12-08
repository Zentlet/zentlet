import type { BillingInterval } from './billing.types';

export const FEATURES = ['transactions', 'dashboard', 'categories', 'ai', 'budgets', 'export', 'email_import'] as const;
export type Feature = (typeof FEATURES)[number];

export type PlanPrice = {
  amount: number;
  currency: string;
  interval: BillingInterval;
};

type Plan = {
  name: string;
  features: readonly Feature[];
  price: PlanPrice | null;
};

export const PLANS = {
  free: {
    name: 'Free',
    features: ['transactions', 'dashboard', 'categories', 'ai'],
    price: null,
  },
  pro: {
    name: 'Pro',
    features: FEATURES,
    price: { amount: 1490, currency: 'PEN', interval: 'month' },
  },
} as const satisfies Record<string, Plan>;

export type PlanKey = keyof typeof PLANS;

export const DEFAULT_PLAN: PlanKey = 'free';
export const PAID_PLAN_KEYS = ['pro'] as const satisfies readonly PlanKey[];
export type PaidPlanKey = (typeof PAID_PLAN_KEYS)[number];

export function isPlanKey(value: string): value is PlanKey {
  return Object.hasOwn(PLANS, value);
}

export function planPrice(plan: PaidPlanKey): PlanPrice {
  return PLANS[plan].price;
}

export function planFeatures(plan: PlanKey): readonly Feature[] {
  return PLANS[plan].features;
}
