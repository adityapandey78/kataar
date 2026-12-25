import { HTTP_METHOD, PAYMENT_PROVIDER, type PaymentProviderName } from '@kataar/shared';
import { api } from '@/common/services/api';
import type { EventDetails } from '@/common/types/event';
import type { Checkout, Hold } from '@/modules/checkout/types/checkout';

/** The only provider the storefront can open a payment window for. */
const PROVIDER: PaymentProviderName = PAYMENT_PROVIDER.RAZORPAY;

const holdPath = (storeSlug: string, holdId: string) => `/v1/store/${storeSlug}/holds/${holdId}`;

export const getHold = (storeSlug: string, holdId: string) =>
  api<Hold>(HTTP_METHOD.GET, holdPath(storeSlug, holdId));

export const getHeldEvent = (storeSlug: string, eventId: string) =>
  api<EventDetails>(HTTP_METHOD.GET, `/v1/store/${storeSlug}/events/${eventId}`);

export const getCheckout = (storeSlug: string, checkoutId: string) =>
  api<Checkout>(HTTP_METHOD.GET, `/v1/store/${storeSlug}/checkouts/${checkoutId}`);

export const startCheckout = (storeSlug: string, holdId: string) =>
  api<Checkout>(HTTP_METHOD.POST, `${holdPath(storeSlug, holdId)}/checkout`, {
    provider: PROVIDER,
  });

/** For free tickets, which have nothing to pay. */
export const claimHold = (storeSlug: string, holdId: string) =>
  api(HTTP_METHOD.POST, `${holdPath(storeSlug, holdId)}/claim`);

export const releaseHold = (storeSlug: string, holdId: string) =>
  api(HTTP_METHOD.DELETE, holdPath(storeSlug, holdId));
