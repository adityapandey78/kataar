import { HTTP_METHOD } from '@kataar/shared';
import { api } from '@/common/services/api';
import type { Bank, Payee, Payouts } from '@/modules/money/types/services';

export const payoutsQuestion = {
  key: ['payouts'],
  ask: () => api<Payouts>(HTTP_METHOD.GET, '/v1/payouts'),
};
export const setUpPayouts = (payee: Payee) => api(HTTP_METHOD.POST, '/v1/payout-account', payee);
export const changeBank = (bank: Bank) => api(HTTP_METHOD.PUT, '/v1/payout-account/bank', bank);
