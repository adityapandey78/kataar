import { z } from 'zod';
import { PAYMENT_PROVIDER } from '@kataar/shared';
import { callProvider, readResponse } from '@/modules/payments/providers/payment-provider.js';
import type { RazorpayCredentials, RazorpayRequest } from '@/modules/payments/types/providers.js';

export const callRazorpay = async <T>(
  { apiUrl, keyId, keySecret }: RazorpayCredentials,
  schema: z.ZodType<T>,
  { method, path, body, headers }: RazorpayRequest,
): Promise<T> => {
  const answer = await callProvider(PAYMENT_PROVIDER.RAZORPAY, {
    method,
    baseURL: apiUrl,
    url: path,
    auth: { username: keyId, password: keySecret },
    headers,
    data: body,
  });
  return readResponse(PAYMENT_PROVIDER.RAZORPAY, schema, answer);
};

/** What we wrote onto a refund or a transfer, to know it again. Razorpay sends an empty array when there is nothing. */
export const notesSchema = z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]);

export const readNote = (
  notes: z.infer<typeof notesSchema> | null | undefined,
  name: string,
): string | null => {
  if (!notes || Array.isArray(notes)) {
    return null;
  }
  const note = notes[name];
  return typeof note === 'string' ? note : null;
};
