'use client';
import { passkeyClient } from '@better-auth/passkey/client';
import { emailOTPClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { apiUrl, ApiError, fetchInTime, inWords } from '@/common/services/api';
import type { Looking } from '@/common/types/services';

export const authClient = createAuthClient({
  baseURL: `${apiUrl}/v1/auth`,
  plugins: [emailOTPClient(), passkeyClient()],
  fetchOptions: { customFetchImpl: fetchInTime },
});

export const useViewer = (): Looking => {
  const { data, error, isPending, refetch } = authClient.useSession();
  const failed = error !== null;
  return {
    viewer: data ? { email: data.user.email } : null,
    loading: isPending,
    signedOut: !data && !isPending && !failed,
    failed,
    refresh: refetch,
  };
};

/** The auth client answers with an error instead of throwing one. This makes it behave like `api()`. */
export const orThrow = async <T>(
  answer: Promise<{ data: T; error: { message?: string; code?: string; status?: number } | null }>,
): Promise<T> => {
  const { data, error } = await answer;
  if (error) {
    throw new ApiError(
      error.status ?? 400,
      error.code ?? null,
      inWords(error.status ?? 400, error.code ?? null, error.message),
    );
  }
  return data;
};
