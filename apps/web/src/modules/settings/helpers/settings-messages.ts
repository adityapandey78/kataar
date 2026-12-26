import { MOOD, SIGN } from '@/common/constants/moods';
import { TRY_AGAIN } from '@/common/helpers/account-messages';
import type { ActionMessages } from '@/common/types/helpers';

/** A passkey or a key may have no name, and then nothing stands after the colon. */
const appendName = (text: string, name: string) => (name ? `${text}: ${name}` : text);

/** `what`: "your name" */
export const saveMessages = (what: string): ActionMessages => ({
  success: `Saved: ${what}`,
  failure: `Not saved: ${what}`,
});

export const leaveMessages = (organization: string): ActionMessages => ({
  success: { text: `You left ${organization}`, icon: MOOD.FAREWELL },
  failure: `You are still in ${organization}`,
});

export const PASSWORD_CHANGED: ActionMessages = {
  success: 'Password changed. Other devices are logged out.',
  failure: 'Your password was not changed',
  unknownOutcome: {
    text: 'We could not tell if your password changed',
    reason:
      'We could not tell whether your password was changed. If it was, you get an email about it.',
  },
};
export const passwordLinkSent = (email: string): ActionMessages => ({
  success: {
    text: `Link on its way to ${email}`,
    screenReaderText: `A link is on its way to ${email}. It works once, for one hour.`,
  },
  failure: 'No link was sent',
  unknownOutcome: TRY_AGAIN,
});
export const passkeyRemoved = (name: string): ActionMessages => ({
  success: {
    text: 'Passkey removed. Your device may still offer it.',
    screenReaderText: `The passkey ${name && `${name} `}is removed. Your device may still offer it, but it no longer works here.`,
  },
  failure: appendName('Passkey not removed', name),
});
export const deviceLoggedOut = (device: string): ActionMessages => ({
  success: {
    text: `Logged out: ${device}`,
    screenReaderText: `${device} is logged out.`,
    icon: MOOD.SAFE,
  },
  failure: { text: `Still logged in: ${device}`, icon: SIGN.ALERT },
});
export const OTHERS_LOGGED_OUT: ActionMessages = {
  success: { text: 'You are logged out everywhere but here.', icon: MOOD.SAFE },
  failure: { text: 'Your other devices are still logged in', icon: SIGN.ALERT },
};

export const keyCreated = (name: string): ActionMessages => ({
  success: {
    text: `Key made. Copy it now: ${name}`,
    screenReaderText: `The key ${name} is made. It is shown once, so copy it now.`,
  },
  failure: 'No key was made',
  unknownOutcome: {
    text: 'We could not tell if a key was made',
    reason:
      'We could not tell whether a key was made. If a new one is in the list, revoke it: its secret is gone.',
  },
});
export const keyRevoked = (name: string): ActionMessages => ({
  success: {
    text: appendName('Key revoked', name),
    screenReaderText: `The key ${name && `${name} `}is revoked. It stops working within a few seconds.`,
    icon: MOOD.SAFE,
  },
  failure: { text: appendName('This key still works', name), icon: SIGN.ALERT },
});

export const addressAdded = (host: string): ActionMessages => ({
  // Without its name: what to do now must not be the part that is cut
  success: {
    text: 'Address added. Copy its secret now.',
    screenReaderText: `${host} is added. Its secret is shown once, so copy it now.`,
  },
  failure: `Address not added: ${host}`,
  unknownOutcome: {
    text: 'We could not tell if the address was added',
    reason:
      'We could not tell whether the address was added. If it is in the list, remove it and add it again: its secret was not shown.',
  },
});
export const addressRemoved = (host: string): ActionMessages => ({
  success: {
    text: `Address removed: ${host}`,
    screenReaderText: `${host} is removed. Nothing more is sent to it.`,
  },
  failure: `Address not removed: ${host}`,
});
export const webhookTurnedOff = (host: string): ActionMessages => ({
  success: {
    text: `Turned off: ${host}`,
    screenReaderText: `${host} is off. Bookings made now are not sent, and not sent later either.`,
    icon: SIGN.SALES,
  },
  failure: `Still on: ${host}`,
});
export const webhookTurnedOn = (host: string): ActionMessages => ({
  success: {
    text: `Turned on: ${host}`,
    screenReaderText: `${host} is on. New bookings are sent to it.`,
  },
  failure: `Still off: ${host}`,
});
export const testSent = (host: string): ActionMessages => ({
  success: `Test on its way to ${host}`,
  failure: `Test not sent: ${host}`,
});
export const deliverySentAgain = (host: string): ActionMessages => ({
  success: `On its way again to ${host}`,
  failure: `Not sent again: ${host}`,
});
