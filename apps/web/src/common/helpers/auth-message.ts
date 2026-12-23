import { ApiError, messageOf } from '@/common/services/api';

/** What to tell someone whose sign-in, invitation or account change was refused. */
export function authMessage({ code, message }: { code?: string | null; message?: string }): string {
  switch (code) {
    case 'INVALID_OTP':
      return 'That code is not right. Check it and try again.';
    case 'OTP_EXPIRED':
      return 'That code has expired. Ask for a new one.';
    case 'TOO_MANY_ATTEMPTS':
      return 'Too many wrong codes. Ask for a new one.';
    case 'AUTH_CANCELLED':
    case 'PASSKEY_NOT_FOUND':
      return 'No passkey was used. Sign in with your email instead.';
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
    default:
      return message ?? 'Something went wrong. Try again.';
  }
}

export const explainAuth = (error: unknown): string => (error instanceof ApiError ? authMessage(error) : messageOf(error));
