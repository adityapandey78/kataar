import { readFromTab, saveInTab } from '@/common/helpers/tab-storage';
import { PAYMENT_WINDOW, type PaymentWindow } from '@/modules/checkout/constants/checkout';

const paidKey = (holdId: string) => `paid:${holdId}`;

/** The API may hear of it seconds later, and a page that is loaded again until then must not ask for the money a second time. */
export const rememberPaid = (holdId: string): void =>
  saveInTab(paidKey(holdId), PAYMENT_WINDOW.PAID);

export const readPaymentWindow = (holdId: string): PaymentWindow =>
  readFromTab(paidKey(holdId)) ? PAYMENT_WINDOW.PAID : PAYMENT_WINDOW.CLOSED;
