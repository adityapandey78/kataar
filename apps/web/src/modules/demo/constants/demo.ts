import type { Side } from '@kataar/demo';
import { BUTTON_TONE } from '@/common/constants/looks';
import type { WelcomeWords } from '@/modules/demo/types/demo';

/** The sides whose popup somebody has closed, with a dot between them. */
export const SEEN_COOKIE = 'kataar-demo-seen';
export const SEEN_SECONDS = 365 * 24 * 60 * 60;
/** Without an end, so it goes with the visit and the next one says again what this is. */
export const STRIP_CLOSED_COOKIE = 'kataar-demo-strip-closed';

export const WELCOME: Record<Side, WelcomeWords> = {
  buyer: {
    title: 'Our servers are still in the queue',
    text: 'So this is a demo, and the events, the people and the money are made up. Nothing is charged and no mail is sent, however good your seats are.',
    button: 'Look around',
    tone: BUTTON_TONE.PRIMARY,
  },
  organizer: {
    title: 'Sales are excellent, and made up',
    text: 'So are the events and the buyers, because our servers are still in the queue. Refund whoever you like: nothing is charged and no mail is sent.',
    button: 'Take over the store',
    tone: BUTTON_TONE.PLAIN,
  },
};
