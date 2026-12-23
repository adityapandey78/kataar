import { callProvider } from '@/modules/payments/providers/payment-provider.js';

export interface RazorpayCredentials {
  apiUrl: string;
  keyId: string;
  keySecret: string;
}

export function callRazorpay(
  { apiUrl, keyId, keySecret }: RazorpayCredentials,
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  body?: object,
  headers?: Record<string, string>,
): Promise<unknown> {
  const credentials = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  return callProvider('razorpay', `${apiUrl}${path}`, {
    method,
    headers: { authorization: `Basic ${credentials}`, 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
}

export const unixSeconds = (date: Date) => Math.floor(date.getTime() / 1000);
