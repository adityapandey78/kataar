import type { BusinessType, Json, PayoutsView } from '@kataar/shared';
import { api } from '@/common/services/api';

export type Payouts = Json<PayoutsView>;
export type OnePayout = Payouts['payouts'][number];
export type Account = NonNullable<Payouts['account']>;

export interface Bank {
  holderName: string;
  accountNumber: string;
  ifsc: string;
}
export interface Payee extends Bank {
  legalName: string;
  businessType: BusinessType;
  pan: string;
}

export const payoutsQuestion = { key: ['payouts'], ask: () => api<Payouts>('GET', '/v1/payouts') };
export const setUpPayouts = (payee: Payee) => api('POST', '/v1/payout-account', payee);
export const changeBank = (bank: Bank) => api('PUT', '/v1/payout-account/bank', bank);
