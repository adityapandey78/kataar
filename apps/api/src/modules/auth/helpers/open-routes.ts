import { isUUID } from 'class-validator';

export const SEND_CODE_PATH = '/email-otp/send-verification-otp';
export const CODE_FOR_SIGN_IN = 'sign-in';
export const CHANGE_PASSWORD_PATH = '/change-password';
export const LEAVE_PATH = '/organization/leave';
export const GET_SESSION_PATH = '/get-session';

/**
 * The auth library's routes that are reachable over HTTP. Everything else it offers, now or after an upgrade, answers
 * 404: deleting an organization, for one, or managing API keys without our audit trail. Signing up with a password is
 * left out because the address is not proven yet: whoever chose the password would keep it once the owner confirms.
 */
export const OPEN_ROUTES: ReadonlySet<string> = new Set([
  '/sign-in/email',
  '/sign-in/email-otp',
  '/sign-out',
  GET_SESSION_PATH,
  '/request-password-reset',
  '/reset-password',
  SEND_CODE_PATH,

  '/update-user',
  CHANGE_PASSWORD_PATH,
  '/list-sessions',
  '/revoke-session',
  '/revoke-other-sessions',

  '/passkey/generate-register-options',
  '/passkey/verify-registration',
  '/passkey/generate-authenticate-options',
  '/passkey/verify-authentication',
  '/passkey/list-user-passkeys',
  '/passkey/delete-passkey',

  '/organization/create',
  '/organization/update',
  '/organization/set-active',
  LEAVE_PATH,
  '/organization/invite-member',
  '/organization/cancel-invitation',
  '/organization/get-invitation',
  '/organization/accept-invitation',
  '/organization/reject-invitation',
  '/organization/remove-member',
  '/organization/update-member-role',
]);

const ID_FIELDS = ['id', 'invitationId', 'memberId', 'organizationId', 'memberIdOrEmail'] as const;

/** The one field that also takes an address. */
const ID_OR_EMAIL = 'memberIdOrEmail';

/** The first id sent to one of the routes above that is none: half an invitation link, say. The library would hand it to Postgres, which fails on it. */
export const findBrokenId = (sent: Record<string, unknown>): string | undefined =>
  ID_FIELDS.find((field) => {
    const value = sent[field];
    // The route's own validation refuses what is no text
    if (typeof value !== 'string') {
      return false;
    }
    const isEmail = field === ID_OR_EMAIL && value.includes('@');
    return !isEmail && !isUUID(value);
  });

/** Routes that mail the address in their body, so anyone can make us write to anyone. */
export const MAILING_ROUTES: ReadonlySet<string> = new Set([
  SEND_CODE_PATH,
  '/request-password-reset',
  '/organization/invite-member',
]);
