import { HTTP_METHOD } from '@kataar/shared';
import { clearPersonalStorage } from '@/common/helpers/personal-storage';
import { api, authPost, statusOf } from '@/common/services/api';
import type { QueryDefinition } from '@/common/types/hooks';
import type { Account } from '@/common/types/services';

/** It stands under no person, because it is what says who they are. */
export const ACCOUNT_QUERY_KEY = 'account';

const fetchAccount = async (): Promise<Account | null> => {
  try {
    return await api<Account>(HTTP_METHOD.GET, '/v1/account');
  } catch (error) {
    if (statusOf(error) === 401) {
      return null;
    }
    throw error;
  }
};

export const accountQuery: QueryDefinition<Account | null> = {
  key: [ACCOUNT_QUERY_KEY],
  fetch: fetchAccount,
  fetchOnce: true,
};

export const signInWithPassword = (email: string, password: string) =>
  authPost('/sign-in/email', { email, password });
export const signOut = () => authPost('/sign-out').then(clearPersonalStorage);
export const switchOrganization = (organizationId: string) =>
  authPost('/organization/set-active', { organizationId });
export const renameUser = (name: string) => authPost('/update-user', { name });
