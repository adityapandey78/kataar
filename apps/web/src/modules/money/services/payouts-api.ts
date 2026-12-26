import { HTTP_METHOD } from '@kataar/shared';
import { api } from '@/common/services/api';
import type { BankDetails, Payee, Payouts } from '@/modules/money/types/services';

export const payoutsQuery = {
  key: ['payouts'],
  fetch: () => api<Payouts>(HTTP_METHOD.GET, '/v1/payouts'),
};
export const setUpPayouts = (payee: Payee) => api(HTTP_METHOD.POST, '/v1/payout-account', payee);
export const changeBankAccount = (bank: BankDetails) =>
  api(HTTP_METHOD.PUT, '/v1/payout-account/bank', bank);
