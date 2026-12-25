import { authClient, orThrow } from '@/common/services/auth-client';

/** `email`: whose they are. Inside the dashboard the key says so already. */
export const passkeysQuestion = (email?: string) => ({
  key: [...(email === undefined ? [] : [{ person: email }]), 'passkeys'],
  ask: async () => (await orThrow(authClient.passkey.listUserPasskeys())) ?? [],
});
