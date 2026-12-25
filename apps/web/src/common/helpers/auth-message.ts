import { ApiError, messageOf } from '@/common/services/api';

/** What to tell someone whose sign-in, invitation or account change was refused. `person`: whom it was about, when it was somebody else. */
export const authMessage = (
  { code, message }: { code?: string | null; message?: string },
  person = 'This person',
): string => {
  switch (code) {
    case 'INVALID_OTP':
      return 'That code is not right. Check it and try again.';
    case 'OTP_EXPIRED':
      return 'That code has expired. Ask for a new one.';
    case 'TOO_MANY_ATTEMPTS':
      return 'Too many wrong codes. Ask for a new one.';
    case 'AUTH_CANCELLED':
      return 'No passkey was used. Sign in with your email instead.';
    case 'PASSKEY_NOT_FOUND':
      return 'We do not know this passkey. Sign in with your email instead.';
    // The window was closed, or its time ran out: browsers do not tell these apart, nor do they say whether it was to add one or to use one
    case 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY':
      return 'The passkey window closed before it was done. Try again, or use a code by email.';
    case 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED':
      return 'This device already has a passkey for Kataar.';
    case 'INVALID_EMAIL':
      return 'That email is not complete.';
    case 'INVALID_EMAIL_OR_PASSWORD':
      return 'That email and password do not match. Try again, or use a code.';
    case 'INVALID_PASSWORD':
      return 'That is not your current password.';
    case 'SESSION_NOT_FRESH':
      return 'For your safety, log out and in again, then add the passkey.';
    case 'ERROR_CEREMONY_ABORTED':
      return 'No passkey was added.';
    case 'INVALID_TOKEN':
      return 'This link has expired or was already used. Ask for a new one.';
    case 'INVITATION_NOT_FOUND':
      return 'This invitation has expired, was cancelled or was already answered. Ask whoever invited you for a new one.';
    case 'ID_NOT_VALID':
      return 'Part of this link is missing. Open it again from the email.';
    case 'YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION':
      return 'This invitation was sent to another email address. Sign in with that one.';
    case 'USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION':
      return `${person} is already invited. Use "Send again" in the list.`;
    case 'USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION':
      return `${person} is already on the team.`;
    case 'INVITATION_LIMIT_REACHED':
      return '100 invitations are waiting for an answer. Cancel one first.';
    case 'MEMBER_NOT_FOUND':
      return 'This person is no longer on the team.';
    case 'YOU_CANNOT_LEAVE_THE_ORGANIZATION_AS_THE_ONLY_OWNER':
      return 'You are the only owner, so you cannot leave yet. Make somebody else an owner first, under Team.';
    case 'YOU_ARE_NOT_ALLOWED_TO_INVITE_USERS_TO_THIS_ORGANIZATION':
    case 'YOU_ARE_NOT_ALLOWED_TO_INVITE_USER_WITH_THIS_ROLE':
    case 'YOU_ARE_NOT_ALLOWED_TO_CANCEL_THIS_INVITATION':
    case 'YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_MEMBER':
    case 'YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_MEMBER':
    case 'YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_ORGANIZATION':
      return 'Your role cannot do this. An owner or admin can change that.';
    case 'ORGANIZATION_ALREADY_EXISTS':
    case 'ORGANIZATION_SLUG_ALREADY_TAKEN':
      return 'That address is taken. Try another.';
    default:
      return message ?? 'Something went wrong. Try again.';
  }
};

/** No toast for these, because the place where it was typed or asked says it already. */
const SLIPS: ReadonlySet<string | null> = new Set([
  // A slip of the finger
  'INVALID_OTP',
  'OTP_EXPIRED',
  'TOO_MANY_ATTEMPTS',
  'INVALID_EMAIL',
  'INVALID_EMAIL_OR_PASSWORD',
  'INVALID_PASSWORD',
  'PASSWORD_TOO_SHORT',
  'PASSWORD_TOO_LONG',
  // A change of mind
  'AUTH_CANCELLED',
  'ERROR_CEREMONY_ABORTED',
  'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY',
  // Somebody else was faster, so "still on the team" or "still open" would be wrong
  'MEMBER_NOT_FOUND',
  'INVITATION_NOT_FOUND',
]);
export const isSlip = (error: unknown): boolean =>
  error instanceof ApiError && SLIPS.has(error.code);

export const explainAuth = (error: unknown, person?: string): string =>
  error instanceof ApiError ? authMessage(error, person) : messageOf(error);
