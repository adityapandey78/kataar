import { AUTH_ERROR } from '@kataar/shared';
import { explainAuth } from '@/common/helpers/auth-message';
import { api, authPost, isRefusal } from '@/common/services/api';
import { authClient, throwOnAuthError } from '@/common/services/auth-client';
import type { Invitation } from '@/modules/auth/types/services';

export const sendCode = (email: string) =>
  authPost('/email-otp/send-verification-otp', { email, type: 'sign-in' });

/** Creates the account when the address is new. */
export const signInWithCode = async (email: string, otp: string): Promise<string> => {
  await authPost('/sign-in/email-otp', { email, otp });
  return email;
};

export const signInWithPasskey = async (): Promise<string> =>
  (await throwOnAuthError(authClient.signIn.passkey()))!.user.email;

export const requestPasswordReset = (email: string) =>
  authPost('/request-password-reset', { email });

export const resetPassword = (token: string, newPassword: string) =>
  authPost('/reset-password', { token, newPassword });

/** Some refusals are final, because it is for somebody else, or over: they are an answer. What only failed to load is asked for again. */
export const invitationQuery = (userId: string, invitationId: string) => ({
  key: [{ person: userId }, 'invitation', invitationId],
  fetch: () =>
    api
      .get<Invitation>(
        `/v1/auth/organization/get-invitation?id=${encodeURIComponent(invitationId)}`,
      )
      .then(
        (invitation) => ({ invitation }),
        (failure: unknown) => {
          if (!isRefusal(failure)) {
            throw failure;
          }
          return {
            refusal: explainAuth(failure),
            isForSomebodyElse: failure.code === AUTH_ERROR.INVITED_SOMEBODY_ELSE,
          };
        },
      ),
});

export const acceptInvitation = (invitationId: string) =>
  authPost('/organization/accept-invitation', { invitationId });

export const rejectInvitation = (invitationId: string) =>
  authPost('/organization/reject-invitation', { invitationId });

export const createOrganization = (name: string, slug: string) =>
  authPost('/organization/create', { name, slug });
