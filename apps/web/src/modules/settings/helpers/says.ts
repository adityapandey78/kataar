import { MOOD, SIGN } from '@/common/constants/moods';
import { TRY_AGAIN } from '@/common/helpers/account-says';
import type { Says } from '@/common/helpers/operation';

/** A passkey or a key may have no name, and then nothing stands after the colon. */
const naming = (words: string, name: string) => (name ? `${words}: ${name}` : words);

/** `what`: "your name" */
export const saved = (what: string): Says => ({
  done: `Saved: ${what}`,
  failed: `Not saved: ${what}`,
});

export const left = (organization: string): Says => ({
  done: { words: `You left ${organization}`, mark: MOOD.FAREWELL },
  failed: `You are still in ${organization}`,
});

export const PASSWORD_CHANGED: Says = {
  done: 'Password changed. Other devices are logged out.',
  failed: 'Your password was not changed',
  unsure: {
    words: 'We could not tell if your password changed',
    reason:
      'We could not tell whether your password was changed. If it was, you get an email about it.',
  },
};
export const passwordLinkSent = (email: string): Says => ({
  done: {
    words: `Link on its way to ${email}`,
    spoken: `A link is on its way to ${email}. It works once, for one hour.`,
  },
  failed: 'No link was sent',
  unsure: TRY_AGAIN,
});
export const passkeyRemoved = (name: string): Says => ({
  done: {
    words: 'Passkey removed. Your device may still offer it.',
    spoken: `The passkey ${name && `${name} `}is removed. Your device may still offer it, but it no longer works here.`,
  },
  failed: naming('Passkey not removed', name),
});
export const deviceLoggedOut = (device: string): Says => ({
  done: { words: `Logged out: ${device}`, spoken: `${device} is logged out.`, mark: MOOD.SAFE },
  failed: { words: `Still logged in: ${device}`, mark: SIGN.ALERT },
});
export const OTHERS_LOGGED_OUT: Says = {
  done: { words: 'You are logged out everywhere but here.', mark: MOOD.SAFE },
  failed: { words: 'Your other devices are still logged in', mark: SIGN.ALERT },
};

export const keyMade = (name: string): Says => ({
  done: {
    words: `Key made. Copy it now: ${name}`,
    spoken: `The key ${name} is made. It is shown once, so copy it now.`,
  },
  failed: 'No key was made',
  unsure: {
    words: 'We could not tell if a key was made',
    reason:
      'We could not tell whether a key was made. If a new one is in the list, revoke it: its secret is gone.',
  },
});
export const keyRevoked = (name: string): Says => ({
  done: {
    words: naming('Key revoked', name),
    spoken: `The key ${name && `${name} `}is revoked. It stops working within a few seconds.`,
    mark: MOOD.SAFE,
  },
  failed: { words: naming('This key still works', name), mark: SIGN.ALERT },
});

export const addressAdded = (host: string): Says => ({
  // Without its name: what to do now must not be the part that is cut
  done: {
    words: 'Address added. Copy its secret now.',
    spoken: `${host} is added. Its secret is shown once, so copy it now.`,
  },
  failed: `Address not added: ${host}`,
  unsure: {
    words: 'We could not tell if the address was added',
    reason:
      'We could not tell whether the address was added. If it is in the list, remove it and add it again: its secret was not shown.',
  },
});
export const addressRemoved = (host: string): Says => ({
  done: {
    words: `Address removed: ${host}`,
    spoken: `${host} is removed. Nothing more is sent to it.`,
  },
  failed: `Address not removed: ${host}`,
});
export const turnedOff = (host: string): Says => ({
  done: {
    words: `Turned off: ${host}`,
    spoken: `${host} is off. Bookings made now are not sent, and not sent later either.`,
    mark: SIGN.SALES,
  },
  failed: `Still on: ${host}`,
});
export const turnedOn = (host: string): Says => ({
  done: { words: `Turned on: ${host}`, spoken: `${host} is on. New bookings are sent to it.` },
  failed: `Still off: ${host}`,
});
export const testSent = (host: string): Says => ({
  done: `Test on its way to ${host}`,
  failed: `Test not sent: ${host}`,
});
export const sentAgain = (host: string): Says => ({
  done: `On its way again to ${host}`,
  failed: `Not sent again: ${host}`,
});
