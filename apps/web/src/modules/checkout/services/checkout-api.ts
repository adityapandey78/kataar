import { PAYMENT_PROVIDER, type PaymentProviderName } from '@kataar/shared';
import { api } from '@/common/services/api';
import type { EventDetails } from '@/common/types/event';
import type { Checkout, Hold } from '@/modules/checkout/types/checkout';

/** The only provider the storefront can open a payment window for. */
const PROVIDER: PaymentProviderName = PAYMENT_PROVIDER.RAZORPAY;

const holdPath = (storeSlug: string, holdId: string) => `/v1/store/${storeSlug}/holds/${holdId}`;

export const getHold = (storeSlug: string, holdId: string) =>
  api.get<Hold>(holdPath(storeSlug, holdId));

export const getHeldEvent = (storeSlug: string, eventId: string) =>
  api.get<EventDetails>(`/v1/store/${storeSlug}/events/${eventId}`);

export const getCheckout = (storeSlug: string, checkoutId: string) =>
  api.get<Checkout>(`/v1/store/${storeSlug}/checkouts/${checkoutId}`);

export const startCheckout = (storeSlug: string, holdId: string) =>
  api.post<Checkout>(`${holdPath(storeSlug, holdId)}/checkout`, {
    provider: PROVIDER,
  });

export const claimHold = (storeSlug: string, holdId: string) =>
  api.post(`${holdPath(storeSlug, holdId)}/claim`);

export const releaseHold = (storeSlug: string, holdId: string) =>
  api.delete(holdPath(storeSlug, holdId));
