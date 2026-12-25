import { callProvider } from '@/modules/payments/providers/payment-provider.js';

export interface RazorpayCredentials {
  apiUrl: string;
  keyId: string;
  keySecret: string;
}

export const callRazorpay = (
  { apiUrl, keyId, keySecret }: RazorpayCredentials,
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  body?: object,
  headers?: Record<string, string>,
): Promise<unknown> => {
  return callProvider('razorpay', {
    method,
    baseURL: apiUrl,
    url: path,
    auth: { username: keyId, password: keySecret },
    headers,
    data: body,
  });
};

export const unixSeconds = (date: Date) => Math.floor(date.getTime() / 1000);
