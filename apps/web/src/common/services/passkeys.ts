import { authClient, throwOnAuthError } from '@/common/services/auth-client';

/** Inside the dashboard the key says so already. */
export const passkeysQuery = (email?: string) => ({
  key: [...(email === undefined ? [] : [{ person: email }]), 'passkeys'],
  fetch: async () => (await throwOnAuthError(authClient.passkey.listUserPasskeys())) ?? [],
});
