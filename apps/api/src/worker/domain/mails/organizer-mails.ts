import { TYPE_NAMES } from '@kataar/shared';
import { ORGANIZER_CHECK_STATE } from '@/common/constants/trust.js';
import { ANSWER_US, eventPageOf, letter } from '@/worker/domain/mails/letter.js';
import type { Letter, MailContext } from '@/worker/types/domain.js';

export const storeIsBeingChecked = (context: MailContext): Letter | null => {
  const { web, seller, check, event } = context;
  if (!event || check?.state !== ORGANIZER_CHECK_STATE.WAITING) {
    return null;
  }
  return letter('We are checking your store', [
    `${event.name} is on sale, and your link works: ${eventPageOf(context)}`,
    'Before Explore shows an organizer, a person here takes a look. You hear from us within a working day.',
    seller
      ? `${seller.phone ? `We may call ${seller.phone}, so please pick up.` : 'We write to you if we need to know more.'} Until then, share your link. Nothing about your sales waits for us.`
      : `One thing is missing for that: tell buyers who sells, in your settings: ${web}/dashboard/settings. Until then, share your link. Nothing about your sales waits for us.`,
    ANSWER_US,
  ]);
};

export const storeIsApproved = ({ web, store, check }: MailContext): Letter | null => {
  if (check?.state !== ORGANIZER_CHECK_STATE.APPROVED) {
    return null;
  }
  return letter('You are on Explore', [
    `${store.name} is checked, once and for all your events. Each of them shows on Explore as long as it is on sale: ${web}/explore`,
    'A poster, an address and a few words about the event bring you more people.',
    ANSWER_US,
  ]);
};

export const storeNeedsMore = ({ store, check }: MailContext): Letter | null => {
  if (check?.state !== ORGANIZER_CHECK_STATE.NOT_YET || !check.reason) {
    return null;
  }
  return letter('Not on Explore yet: one thing is missing', [
    `We could not finish checking ${store.name}. ${check.reason}`,
    'Answer this email once that is done, and we look again within a working day. You can go on selling with your link meanwhile.',
    ANSWER_US,
  ]);
};

export const eventIsOffExplore = ({ event }: MailContext): Letter | null => {
  if (!event?.takenOffBecause) {
    return null;
  }
  return letter(`${event.name} is off Explore for now`, [
    `We took ${event.name} off Explore. ${event.takenOffBecause}`,
    `Your link still works${event.onSale ? ', tickets are still on sale' : ''}, and tickets sold stay valid. Do you see it differently? Answer this email and tell us why.`,
    ANSWER_US,
  ]);
};

export const eventIsBackOnExplore = (context: MailContext): Letter | null => {
  const { event } = context;
  if (!event || event.takenOffBecause) {
    return null;
  }
  return letter(`${event.name} is back on Explore`, [
    `We are done, and nothing of ours keeps ${event.name} off Explore any more: ${eventPageOf(context)}`,
    'Thank you for your patience.',
    ANSWER_US,
  ]);
};

export const salesAreStopped = ({ event }: MailContext): Letter | null => {
  if (!event?.stoppedBecause) {
    return null;
  }
  return letter(`We have stopped the sales of ${event.name}`, [
    `Nobody can buy tickets for ${event.name} for now. ${event.stoppedBecause}`,
    'Tickets sold stay as they are. The money of this event is not paid out until this is settled.',
    'Answer this email and tell us what we should know. If everything is in order, sales open again on the same day.',
  ]);
};

export const salesAreOpenAgain = ({ event }: MailContext): Letter | null => {
  if (!event || event.stoppedBecause) {
    return null;
  }
  return letter(
    event.onSale ? `${event.name} is on sale again` : `We are done with ${event.name}`,
    [
      `We are done, and everything is in order. ${event.onSale ? 'Sales are open again' : 'Sales are closed, as they were before'}, and payouts run as usual. We are sorry for the stop.`,
      ANSWER_US,
    ],
  );
};

export const eventHasNewCategory = ({ web, event }: MailContext): Letter | null => {
  if (!event?.type) {
    return null;
  }
  return letter(`We moved ${event.name} to ${TYPE_NAMES[event.type].many}`, [
    `People look for it there. Nothing else has changed. If that is wrong, change it back under "What it is": ${web}/dashboard/shows/${event.id}`,
    ANSWER_US,
  ]);
};
