import { AUTH_ERROR } from '@kataar/shared';
import { ApiError, messageOf } from '@/common/services/api';

/** What to tell someone whose sign-in, invitation or account change was refused. `person`: whom it was about, when it was somebody else. */
export const authMessage = (
  { code, message }: { code?: string | null; message?: string },
  person = 'This person',
): string => {
  switch (code) {
    case AUTH_ERROR.INVALID_OTP:
      return 'That code is not right. Check it and try again.';
    case AUTH_ERROR.OTP_EXPIRED:
      return 'That code has expired. Ask for a new one.';
    case AUTH_ERROR.TOO_MANY_ATTEMPTS:
      return 'Too many wrong codes. Ask for a new one.';
    case AUTH_ERROR.AUTH_CANCELLED:
      return 'No passkey was used. Sign in with your email instead.';
    case AUTH_ERROR.PASSKEY_NOT_FOUND:
      return 'We do not know this passkey. Sign in with your email instead.';
    // The window was closed, or its time ran out: browsers do not tell these apart, nor do they say whether it was to add one or to use one
    case AUTH_ERROR.PASSKEY_WINDOW_CLOSED:
      return 'The passkey window closed before it was done. Try again, or use a code by email.';
    case AUTH_ERROR.PASSKEY_KNOWN_ALREADY:
      return 'This device already has a passkey for Kataar.';
    case AUTH_ERROR.INVALID_EMAIL:
      return 'That email is not complete.';
    case AUTH_ERROR.INVALID_EMAIL_OR_PASSWORD:
      return 'That email and password do not match. Try again, or use a code.';
    case AUTH_ERROR.INVALID_PASSWORD:
      return 'That is not your current password.';
    case AUTH_ERROR.SESSION_NOT_FRESH:
      return 'For your safety, log out and in again, then add the passkey.';
    case AUTH_ERROR.PASSKEY_ABORTED:
      return 'No passkey was added.';
    case AUTH_ERROR.INVALID_TOKEN:
      return 'This link has expired or was already used. Ask for a new one.';
    case AUTH_ERROR.INVITATION_NOT_FOUND:
      return 'This invitation has expired, was cancelled or was already answered. Ask whoever invited you for a new one.';
    case AUTH_ERROR.ID_NOT_VALID:
      return 'Part of this link is missing. Open it again from the email.';
    case AUTH_ERROR.INVITED_SOMEBODY_ELSE:
      return 'This invitation was sent to another email address. Sign in with that one.';
    case AUTH_ERROR.ALREADY_INVITED:
      return `${person} is already invited. Use "Send again" in the list.`;
    case AUTH_ERROR.ALREADY_ON_THE_TEAM:
      return `${person} is already on the team.`;
    case AUTH_ERROR.INVITATION_LIMIT_REACHED:
      return '100 invitations are waiting for an answer. Cancel one first.';
    case AUTH_ERROR.MEMBER_NOT_FOUND:
      return 'This person is no longer on the team.';
    case AUTH_ERROR.ONLY_OWNER:
      return 'You are the only owner, so you cannot leave yet. Make somebody else an owner first, under Team.';
    case AUTH_ERROR.MAY_NOT_INVITE:
    case AUTH_ERROR.MAY_NOT_INVITE_WITH_ROLE:
    case AUTH_ERROR.MAY_NOT_CANCEL_INVITATION:
    case AUTH_ERROR.MAY_NOT_CHANGE_MEMBER:
    case AUTH_ERROR.MAY_NOT_REMOVE_MEMBER:
    case AUTH_ERROR.MAY_NOT_CHANGE_ORGANIZATION:
      return 'Your role cannot do this. An owner or admin can change that.';
    case AUTH_ERROR.ORGANIZATION_ALREADY_EXISTS:
    case AUTH_ERROR.ORGANIZATION_SLUG_ALREADY_TAKEN:
      return 'That address is taken. Try another.';
    default:
      return message ?? 'Something went wrong. Try again.';
  }
};

/** No toast for these, because the place where it was typed or asked says it already. */
const SLIPS: ReadonlySet<string | null> = new Set([
  // A slip of the finger
  AUTH_ERROR.INVALID_OTP,
  AUTH_ERROR.OTP_EXPIRED,
  AUTH_ERROR.TOO_MANY_ATTEMPTS,
  AUTH_ERROR.INVALID_EMAIL,
  AUTH_ERROR.INVALID_EMAIL_OR_PASSWORD,
  AUTH_ERROR.INVALID_PASSWORD,
  AUTH_ERROR.PASSWORD_TOO_SHORT,
  AUTH_ERROR.PASSWORD_TOO_LONG,
  // A change of mind
  AUTH_ERROR.AUTH_CANCELLED,
  AUTH_ERROR.PASSKEY_ABORTED,
  AUTH_ERROR.PASSKEY_WINDOW_CLOSED,
  // Somebody else was faster, so "still on the team" or "still open" would be wrong
  AUTH_ERROR.MEMBER_NOT_FOUND,
  AUTH_ERROR.INVITATION_NOT_FOUND,
]);
export const isSlip = (error: unknown): boolean =>
  error instanceof ApiError && SLIPS.has(error.code);

export const explainAuth = (error: unknown, person?: string): string =>
  error instanceof ApiError ? authMessage(error, person) : messageOf(error);
