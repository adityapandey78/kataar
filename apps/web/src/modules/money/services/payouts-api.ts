import { type BusinessType, HTTP_METHOD, type Json, type PayoutsView } from '@kataar/shared';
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

export const payoutsQuestion = {
  key: ['payouts'],
  ask: () => api<Payouts>(HTTP_METHOD.GET, '/v1/payouts'),
};
export const setUpPayouts = (payee: Payee) => api(HTTP_METHOD.POST, '/v1/payout-account', payee);
export const changeBank = (bank: Bank) => api(HTTP_METHOD.PUT, '/v1/payout-account/bank', bank);
