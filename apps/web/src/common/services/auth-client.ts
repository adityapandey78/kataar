'use client';
import { passkeyClient } from '@better-auth/passkey/client';
import { emailOTPClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { HTTP_METHOD } from '@kataar/shared';
import { logFailure } from '@/common/helpers/log-failure';
import { apiUrl, ApiError, errorMessageFor, GIVE_UP_MS } from '@/common/services/api';
import type { ViewerState } from '@/common/types/services';

/** The library sends with `fetch`. A change is not given up: nobody would know whether it happened. */
const fetchInTime: typeof fetch = (url, init = {}) => {
  if (init.method !== HTTP_METHOD.GET) {
    return fetch(url, init);
  }
  const late = AbortSignal.timeout(GIVE_UP_MS);
  return fetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, late]) : late });
};

export const authClient = createAuthClient({
  baseURL: `${apiUrl}/v1/auth`,
  plugins: [emailOTPClient(), passkeyClient()],
  fetchOptions: { customFetchImpl: fetchInTime },
});

export const useViewer = (): ViewerState => {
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

/** The auth client answers with an error instead of throwing one. */
export const throwOnAuthError = async <T>(
  answer: Promise<{ data: T; error: { message?: string; code?: string; status?: number } | null }>,
): Promise<T> => {
  const { data, error } = await answer;
  if (error) {
    const { status = 400, code = null, message } = error;
    const failure = new ApiError(status, code, errorMessageFor(status, code, message));
    logFailure(failure);
    throw failure;
  }
  return data;
};
