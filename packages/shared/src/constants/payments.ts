import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

export const PAYMENT_PROVIDER = { RAZORPAY: 'razorpay', STRIPE: 'stripe' } as const;
export type PaymentProviderName = ValueOf<typeof PAYMENT_PROVIDER>;
export const PAYMENT_PROVIDER_NAMES = valuesOf(PAYMENT_PROVIDER);
