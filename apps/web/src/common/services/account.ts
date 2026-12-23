import type { AccountView, Json } from '@kataar/shared';
import { forgetPerson } from '@/common/helpers/this-device';
import { api, ApiError, authPost } from '@/common/services/api';

export type Account = Json<AccountView>;
export type ActiveOrganization = NonNullable<Account['active']>;

/** Null when nobody is signed in. */
export async function fetchAccount(): Promise<Account | null> {
  try {
    return await api<Account>('GET', '/v1/account');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export const signInWithPassword = (email: string, password: string) => authPost('/sign-in/email', { email, password });
export const signOut = () => authPost('/sign-out').then(forgetPerson);
export const switchOrganization = (organizationId: string) => authPost('/organization/set-active', { organizationId });
export const rename = (name: string) => authPost('/update-user', { name });
