import { HTTP_METHOD, type OrganizerProfile, type Preferences } from '@kataar/shared';
import { api, authPost, nullIfNotFound } from '@/common/services/api';
import { authClient, throwOnAuthError } from '@/common/services/auth-client';
import type { Device, ProfileAnswer, Session } from '@/modules/settings/types/services';

export const savePreferences = (preferences: Preferences) =>
  api(HTTP_METHOD.PUT, '/v1/account/preferences', preferences);

export const renameOrganization = (organizationId: string, name: string) =>
  authPost('/organization/update', { organizationId, data: { name } });
export const leaveOrganization = (organizationId: string) =>
  authPost('/organization/leave', { organizationId });

export const organizerProfileQuery = {
  key: ['organizer-profile'],
  fetch: () => api<ProfileAnswer>(HTTP_METHOD.GET, '/v1/organizer-profile'),
};
export const saveOrganizerProfile = (profile: OrganizerProfile) =>
  api<ProfileAnswer>(HTTP_METHOD.PUT, '/v1/organizer-profile', profile);

/** Every other device is signed out, in case the old password was known to someone else. */
export const changePassword = (currentPassword: string, newPassword: string) =>
  authPost('/change-password', { currentPassword, newPassword, revokeOtherSessions: true });
export const mailPasswordLink = (email: string) => authPost('/request-password-reset', { email });

export const addPasskey = (name: string) =>
  throwOnAuthError(authClient.passkey.addPasskey({ name }));
/** Gone already, after an answer that was lost or by somebody else, is what they wanted. */
export const deletePasskey = (id: string) =>
  nullIfNotFound(authPost('/passkey/delete-passkey', { id }));

export const sessionsQuery = {
  key: ['sessions'],
  fetch: async (): Promise<Device[]> => {
    const [sessions, own] = await Promise.all([
      api<Session[]>(HTTP_METHOD.GET, '/v1/auth/list-sessions'),
      api<{ session: Session }>(HTTP_METHOD.GET, '/v1/auth/get-session'),
    ]);
    return sessions
      .map((session) => ({ ...session, isCurrent: session.token === own.session.token }))
      .toSorted(
        (a, b) =>
          Number(b.isCurrent) - Number(a.isCurrent) || b.updatedAt.localeCompare(a.updatedAt),
      );
  },
};
export const endSession = (token: string) => authPost('/revoke-session', { token });
export const endOtherSessions = () => authPost('/revoke-other-sessions');
