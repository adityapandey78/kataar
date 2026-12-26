import { SIGN_IN_CODE_LENGTH } from '@kataar/shared';
import { MOOD } from '@/common/constants/moods';
import { TRY_AGAIN } from '@/common/helpers/account-messages';
import type { ActionMessages } from '@/common/types/helpers';

export const codeMessages = (email: string): ActionMessages => ({
  success: {
    text: `Code on its way to ${email}`,
    screenReaderText: `A code is on its way to ${email}. It has ${SIGN_IN_CODE_LENGTH} digits and works for 10 minutes.`,
  },
  failure: 'No code was sent',
  unknownOutcome: TRY_AGAIN,
});

export const NEW_CODE_MESSAGES: ActionMessages = {
  success: 'New code on its way. Use the newest email.',
  failure: 'No new code was sent',
  unknownOutcome: TRY_AGAIN,
};

/** Never says whether the address is known. */
export const resetLinkMessages = (email: string): ActionMessages => ({
  success: {
    text: `Look in your inbox: ${email}`,
    screenReaderText: `If an account uses ${email}, a link is on its way. It works once, for one hour.`,
  },
  failure: 'No link was sent',
  unknownOutcome: TRY_AGAIN,
});

export const NEW_PASSWORD_MESSAGES: ActionMessages = {
  success: {
    text: 'Password changed. Log in with the new one.',
    screenReaderText:
      'Password changed. You are logged out on every device. Log in with the new one.',
    icon: MOOD.SAFE,
  },
  failure: 'Your password was not changed',
};

export const openStoreMessages = (storeName: string): ActionMessages => ({
  success: { text: `Your store is ready: ${storeName}`, icon: MOOD.WELCOME },
  failure: 'Your store is not open yet',
});

export const joinMessages = (organizationName: string, roleName: string): ActionMessages => ({
  success: {
    text: `You joined ${organizationName}`,
    screenReaderText: `You joined ${organizationName}. Your role is ${roleName}.`,
    icon: MOOD.WELCOME,
  },
  failure: `You have not joined yet: ${organizationName}`,
});

export const declineMessages = (organizationName: string): ActionMessages => ({
  success: {
    text: `Invitation declined: ${organizationName}`,
    screenReaderText: `You said no to ${organizationName}. You did not join.`,
    icon: MOOD.FAREWELL,
  },
  failure: `The invitation is still open: ${organizationName}`,
});
