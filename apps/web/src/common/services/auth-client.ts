'use client';
import { passkeyClient } from '@better-auth/passkey/client';
import { emailOTPClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import type { Viewer } from '@/common/types/viewer';
import { apiUrl, ApiError } from '@/common/services/api';

export const authClient = createAuthClient({ baseURL: `${apiUrl}/v1/auth`, plugins: [emailOTPClient(), passkeyClient()] });

export function useViewer(): { viewer: Viewer; loading: boolean; refresh(): Promise<void> } {
  const { data, isPending, refetch } = authClient.useSession();
  return { viewer: data ? { email: data.user.email } : null, loading: isPending, refresh: refetch };
}

/** The auth client answers with an error instead of throwing one. This makes it behave like `api()`. */
export async function orThrow<T>(answer: Promise<{ data: T; error: { message?: string; code?: string; status?: number } | null }>): Promise<T> {
  const { data, error } = await answer;
  if (error) throw new ApiError(error.status ?? 400, error.code ?? null, error.message ?? 'Something went wrong. Try again.');
  return data;
}
