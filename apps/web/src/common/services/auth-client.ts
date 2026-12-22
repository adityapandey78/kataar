'use client';
import { passkeyClient } from '@better-auth/passkey/client';
import { emailOTPClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import type { Viewer } from '@/common/types/viewer';
import { apiUrl } from '@/common/services/api';

export const authClient = createAuthClient({ baseURL: `${apiUrl}/v1/auth`, plugins: [emailOTPClient(), passkeyClient()] });

export function useViewer(): { viewer: Viewer; loading: boolean; refresh(): Promise<void> } {
  const { data, isPending, refetch } = authClient.useSession();
  return { viewer: data ? { email: data.user.email } : null, loading: isPending, refresh: refetch };
}
