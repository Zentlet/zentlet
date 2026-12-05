import type { RefundMode } from '../../rules/refund.rules';

export type RefundPaymentInput = {
  paymentId: string;
  mode: RefundMode;
  revokeAccess: boolean;
};
