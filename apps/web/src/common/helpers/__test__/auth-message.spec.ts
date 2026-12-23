import { describe, expect, it } from 'vitest';
import { ApiError } from '@/common/services/api';
import { authMessage, explainAuth } from '@/common/helpers/auth-message';

describe('sign-in messages', () => {
  it('explains refusals in our words', () => {
    expect(authMessage({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' })).toBe('That email and password do not match. Try again, or use a code.');
    expect(authMessage({ code: 'ID_NOT_VALID', message: 'invitationId must be a UUID' })).toMatch(/Part of this link is missing/);
    expect(explainAuth(new ApiError(400, 'INVALID_TOKEN', 'Invalid token'))).toMatch(/link has expired/);
  });

  it('passes on what it does not know, and never shows a technical error', () => {
    expect(authMessage({ code: 'SOMETHING_NEW', message: 'Said plainly' })).toBe('Said plainly');
    expect(explainAuth(new TypeError('Failed to fetch'))).toMatch(/could not reach Kataar/);
  });
});
