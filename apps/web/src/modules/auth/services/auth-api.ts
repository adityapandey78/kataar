import { AUTH_ERROR, HTTP_METHOD, type OrgRole } from '@kataar/shared';
import { explainAuth } from '@/common/helpers/auth-message';
import { api, authPost, isRefusal } from '@/common/services/api';
import { authClient, orThrow } from '@/common/services/auth-client';

export const sendCode = (email: string) =>
  authPost('/email-otp/send-verification-otp', { email, type: 'sign-in' });
/** Creates the account when the address is new. */
export const signInWithCode = (email: string, otp: string) =>
  authPost('/sign-in/email-otp', { email, otp });
/** Tells the email it signed in with, which only the passkey knows. */
export const signInWithPasskey = async () =>
  (await orThrow(authClient.signIn.passkey()))!.user.email;
export const requestPasswordReset = (email: string) =>
  authPost('/request-password-reset', { email });
export const resetPassword = (token: string, newPassword: string) =>
  authPost('/reset-password', { token, newPassword });

export interface Invitation {
  id: string;
  role: OrgRole;
  organizationName: string;
  inviterEmail: string;
}
const FOR_SOMEBODY_ELSE = AUTH_ERROR.INVITED_SOMEBODY_ELSE;
/** Some answers are final: it is for somebody else, or over. What only failed to load is asked for again. */
export const invitationQuestion = (person: string, id: string) => ({
  key: [{ person }, 'invitation', id],
  ask: () =>
    api<Invitation>(
      HTTP_METHOD.GET,
      `/v1/auth/organization/get-invitation?id=${encodeURIComponent(id)}`,
    ).then(
      (invitation) => ({ invitation }),
      (failure: unknown) => {
        if (isRefusal(failure)) {
          return { refusal: explainAuth(failure), misdirected: failure.code === FOR_SOMEBODY_ELSE };
        }
        throw failure;
      },
    ),
});
export const acceptInvitation = (invitationId: string) =>
  authPost('/organization/accept-invitation', { invitationId });
export const rejectInvitation = (invitationId: string) =>
  authPost('/organization/reject-invitation', { invitationId });

/** The new organization becomes the one this session acts for. */
export const createOrganization = (name: string, slug: string) =>
  authPost('/organization/create', { name, slug });
