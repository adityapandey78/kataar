import { HTTP_METHOD, PAYMENT_PROVIDER } from '@kataar/shared';
import { callProvider } from '@/modules/payments/providers/payment-provider.js';

export interface RazorpayCredentials {
  apiUrl: string;
  keyId: string;
  keySecret: string;
}

export const callRazorpay = (
  { apiUrl, keyId, keySecret }: RazorpayCredentials,
  method: typeof HTTP_METHOD.GET | typeof HTTP_METHOD.POST | typeof HTTP_METHOD.PATCH,
  path: string,
  body?: object,
  headers?: Record<string, string>,
): Promise<unknown> => {
  return callProvider(PAYMENT_PROVIDER.RAZORPAY, {
    method,
    baseURL: apiUrl,
    url: path,
    auth: { username: keyId, password: keySecret },
    headers,
    data: body,
  });
};

export const unixSeconds = (date: Date) => Math.floor(date.getTime() / 1000);
