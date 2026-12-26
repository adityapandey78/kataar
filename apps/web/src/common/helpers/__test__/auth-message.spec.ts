import { describe, expect, it } from 'vitest';
import { authMessage, explainAuth, isSilentError } from '@/common/helpers/auth-message';
import { ApiError } from '@/common/services/api';

describe('sign-in messages', () => {
  it('explains refusals in our words', () => {
    expect(
      authMessage({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' }),
    ).toBe('That email and password do not match. Try again, or use a code.');
    expect(authMessage({ code: 'ID_NOT_VALID', message: 'invitationId must be a UUID' })).toMatch(
      /Part of this link is missing/,
    );
    expect(explainAuth(new ApiError(400, 'INVALID_TOKEN', 'Invalid token'))).toMatch(
      /link has expired/,
    );
  });

  it('passes on what it does not know, and never shows a technical error', () => {
    expect(authMessage({ code: 'SOMETHING_NEW', message: 'Said plainly' })).toBe('Said plainly');
    expect(explainAuth(new TypeError('Failed to fetch'))).toMatch(/could not reach Kataar/);
  });

  it('names whom an invitation was for, where that is known', () => {
    const refusal = new ApiError(
      400,
      'USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION',
      'User is already a member of this organization',
    );
    expect(explainAuth(refusal, 'farah@example.com')).toBe(
      'farah@example.com is already on the team.',
    );
    expect(explainAuth(refusal)).toBe('This person is already on the team.');
  });

  it('takes a closed passkey window for a change of mind, and an unknown passkey for a failure', () => {
    // What browsers answer when somebody closes the window, or lets it run out
    const closed = new ApiError(
      400,
      'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY',
      'The operation either timed out or was not allowed. See: https://www.w3.org/TR/webauthn-2/',
    );
    expect(isSilentError(closed)).toBe(true);
    expect(explainAuth(closed)).not.toMatch(/w3\.org|operation/);
    expect(isSilentError(new ApiError(401, 'PASSKEY_NOT_FOUND', 'Passkey not found'))).toBe(false);
  });

  it('says nothing twice about what was gone already', () => {
    // "Still on the team" would be wrong then
    expect(isSilentError(new ApiError(400, 'MEMBER_NOT_FOUND', 'Member not found'))).toBe(true);
  });
});
