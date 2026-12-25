import { SIGN_IN_CODE_LENGTH } from '@kataar/shared';
import { MOOD } from '@/common/constants/moods';
import { TRY_AGAIN } from '@/common/helpers/account-says';
import type { Says } from '@/common/helpers/operation';

export const codeSent = (email: string): Says => ({
  done: {
    words: `Code on its way to ${email}`,
    spoken: `A code is on its way to ${email}. It has ${SIGN_IN_CODE_LENGTH} digits and works for 10 minutes.`,
  },
  failed: 'No code was sent',
  unsure: TRY_AGAIN,
});
export const NEW_CODE_SENT: Says = {
  done: 'New code on its way. Use the newest email.',
  failed: 'No new code was sent',
  unsure: TRY_AGAIN,
};

/** Never says whether the address is known. */
export const resetLinkSent = (email: string): Says => ({
  done: {
    words: `Look in your inbox: ${email}`,
    spoken: `If an account uses ${email}, a link is on its way. It works once, for one hour.`,
  },
  failed: 'No link was sent',
  unsure: TRY_AGAIN,
});
export const PASSWORD_RESET: Says = {
  done: {
    words: 'Password changed. Log in with the new one.',
    spoken: 'Password changed. You are logged out on every device. Log in with the new one.',
    mark: MOOD.SAFE,
  },
  failed: 'Your password was not changed',
};

export const storeOpened = (name: string): Says => ({
  done: { words: `Your store is ready: ${name}`, mark: MOOD.WELCOME },
  failed: 'Your store is not open yet',
});

export const joined = (organization: string, role: string): Says => ({
  done: {
    words: `You joined ${organization}`,
    spoken: `You joined ${organization}. Your role is ${role}.`,
    mark: MOOD.WELCOME,
  },
  failed: `You have not joined yet: ${organization}`,
});
export const declined = (organization: string): Says => ({
  done: {
    words: `Invitation declined: ${organization}`,
    spoken: `You said no to ${organization}. You did not join.`,
    mark: MOOD.FAREWELL,
  },
  failed: `The invitation is still open: ${organization}`,
});
