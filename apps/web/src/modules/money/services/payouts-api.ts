import { api } from '@/common/services/api';
import type { BankDetails, Payee, Payouts } from '@/modules/money/types/services';

export const payoutsQuery = {
  key: ['payouts'],
  fetch: () => api.get<Payouts>('/v1/payouts'),
};
export const setUpPayouts = (payee: Payee) => api.post('/v1/payout-account', payee);
export const changeBankAccount = (bank: BankDetails) => api.put('/v1/payout-account/bank', bank);
