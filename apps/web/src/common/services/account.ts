import { HTTP_METHOD } from '@kataar/shared';
import { forgetPerson } from '@/common/helpers/this-device';
import { api, ApiError, authPost } from '@/common/services/api';
import type { Question } from '@/common/types/hooks';
import type { Account } from '@/common/types/services';

/** The key of the one private answer that stands under no person, because it is what says who they are. */
export const WHO = 'account';

const fetchAccount = async (): Promise<Account | null> => {
  try {
    return await api<Account>(HTTP_METHOD.GET, '/v1/account');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
};

/** Null when nobody is signed in. */
export const accountQuestion: Question<Account | null> = {
  key: [WHO],
  ask: fetchAccount,
  once: true,
};

export const signInWithPassword = (email: string, password: string) =>
  authPost('/sign-in/email', { email, password });
export const signOut = () => authPost('/sign-out').then(forgetPerson);
export const switchOrganization = (organizationId: string) =>
  authPost('/organization/set-active', { organizationId });
export const rename = (name: string) => authPost('/update-user', { name });
