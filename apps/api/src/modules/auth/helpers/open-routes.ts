export const SEND_CODE_PATH = '/email-otp/send-verification-otp';
export const CHANGE_PASSWORD_PATH = '/change-password';
export const LEAVE_PATH = '/organization/leave';

/**
 * The auth library's routes that are reachable over HTTP. Everything else it offers, now or after an upgrade, answers
 * 404: deleting an organization, for one, or managing API keys without our audit trail. Signing up with a password is
 * left out because the address is not proven yet: whoever chose the password would keep it once the owner confirms.
 */
export const OPEN_ROUTES: ReadonlySet<string> = new Set([
  '/sign-in/email',
  '/sign-in/email-otp',
  '/sign-out',
  '/get-session',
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

/** Routes that mail the address in their body, so anyone can make us write to anyone. */
export const MAILING_ROUTES: ReadonlySet<string> = new Set([
  SEND_CODE_PATH,
  '/request-password-reset',
  '/organization/invite-member',
]);
