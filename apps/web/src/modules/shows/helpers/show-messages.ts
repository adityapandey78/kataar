import { salesEndOf } from '@kataar/shared';
import { MOOD, SIGN } from '@/common/constants/moods';
import { ROUTE } from '@/common/constants/routes';
import { SOUND } from '@/common/constants/sounds';
import { plural } from '@/common/helpers/format';
import { undoAction } from '@/common/helpers/toast';
import { isOutcomeUnknown, messageOf } from '@/common/services/api';
import type { ActionMessages, ToastContent } from '@/common/types/helpers';
import { unsureIfSaved, unsureIfWorked } from '@/modules/shows/helpers/message-parts';
import type { Setup } from '@/modules/shows/types/services';

export const draftSaved = (name: string): ActionMessages => {
  const { text } = unsureIfSaved(name);
  return {
    success: {
      text: `Saved as a draft: ${name}`,
      screenReaderText: `Saved as a draft: ${name}. Buyers cannot see it.`,
    },
    failure: `Not saved: ${name}`,
    unknownOutcome: {
      text,
      screenReaderText: `${text}. Look under Drafts before you try again.`,
      action: { label: 'Open Drafts', target: '/dashboard/shows?when=draft' },
      reason: 'We could not tell whether it was saved. Look under Drafts before you try again.',
    },
  };
};

export const changesSaved = (name: string): ActionMessages => {
  const { text } = unsureIfSaved(name);
  return {
    success: `Changes saved: ${name}`,
    failure: `Not saved: ${name}`,
    // If it was saved, saving again is refused, because the event is no longer as it was opened
    unknownOutcome: {
      text,
      screenReaderText: `${text}. Look again before you repeat it.`,
      reason:
        'We could not tell whether it was saved. Look at the event again before you repeat it.',
    },
  };
};

/** Making it anew is refused once it would have begun, or its sales or one of its batches would have ended. The dates of a series are made from each other, so one of them cannot come back alone. */
const canComeBack = (deleted: Setup): boolean =>
  deleted.seriesId === null &&
  [
    deleted.startsAt,
    salesEndOf(deleted),
    ...deleted.ticketTypes.flatMap(({ batches }) => batches.flatMap(({ endsAt }) => endsAt ?? [])),
  ].every((moment) => Date.parse(moment) > Date.now());

/** `putBack` makes it once more. The action answers with the draft as it was, or null when it was gone already. */
export const draftDeleted = (
  name: string,
  putBack: (deleted: Setup) => Promise<Pick<Setup, 'id'>>,
): ActionMessages<Setup | null> => ({
  success: (deleted) => ({
    text: `Deleted: ${name}`,
    screenReaderText: `The draft of ${name} is deleted. Buyers never saw it.`,
    icon: MOOD.FAREWELL,
    ...(deleted && canComeBack(deleted) && { action: undoDeletion(name, () => putBack(deleted)) }),
  }),
  failure: `Not deleted: ${name}`,
  unknownOutcome: unsureIfWorked(name),
});

const undoDeletion = (
  name: string,
  putBack: () => Promise<Pick<Setup, 'id'>>,
): ToastContent['action'] =>
  undoAction({
    progressText: 'Putting it back',
    undo: async () => {
      const { id } = await putBack();
      return {
        text: `It is back: ${name}`,
        action: { label: 'Open it', target: `${ROUTE.EVENTS}/${id}` },
      };
    },
    failure: (error) => ({
      text: isOutcomeUnknown(error)
        ? 'We could not tell whether it was undone. Look under Drafts.'
        : `Not undone. ${messageOf(error)}`,
    }),
  });

/** `opening` is when sales open by themselves, unless buyers can buy at once. */
export const eventPutOnSale = (name: string, opening: string | null): ActionMessages => ({
  success: {
    ...(opening === null
      ? {
          text: `On sale: ${name}`,
          screenReaderText: `${name} is on sale. Buyers can see it and buy now.`,
        }
      : {
          text: `Buyers can see it: ${name}`,
          screenReaderText: `Buyers can see ${name}. Sales open by themselves on ${opening}.`,
        }),
    icon: MOOD.JOY,
    sound: SOUND.STAMP,
  },
  failure: `Not on sale yet: ${name}`,
  unknownOutcome: unsureIfWorked(name),
});

export const openingChanged = (name: string, opening: string): ActionMessages => ({
  success: {
    text: `Sales open ${opening}`,
    screenReaderText: `Saved. Sales for ${name} open on ${opening}.`,
  },
  failure: {
    text: `Not saved: when sales open for ${name}`,
    screenReaderText: `The new opening of ${name} was not saved.`,
  },
  unknownOutcome: unsureIfSaved(`when sales open for ${name}`),
});

export const salesOpened = (name: string): ActionMessages => ({
  success: { text: `Sales are open: ${name}`, icon: MOOD.JOY, sound: SOUND.STAMP },
  failure: `Sales are not open yet: ${name}`,
  unknownOutcome: unsureIfWorked(name),
});

export const salesClosed = (name: string): ActionMessages => ({
  success: {
    text: `Sales closed: ${name}`,
    screenReaderText: `Sales for ${name} are closed. Buyers who are paying can still finish.`,
    icon: SIGN.SALES,
  },
  failure: { text: `Sales are still open: ${name}`, icon: SIGN.ALERT },
  unknownOutcome: unsureIfWorked(name),
});

export const salesReopened = (name: string): ActionMessages => ({
  success: `Sales are open again: ${name}`,
  failure: `Sales are still closed: ${name}`,
  unknownOutcome: unsureIfWorked(name),
});

export const eventCancelled = (name: string): ActionMessages => ({
  success: {
    text: `Cancelled: ${name}`,
    screenReaderText: `${name} is cancelled. The refunds are on their way.`,
    icon: MOOD.FAREWELL,
  },
  failure: { text: `Not cancelled: ${name}`, icon: SIGN.ALERT },
  unknownOutcome: unsureIfWorked(name),
});

/** `refunds` as in "12 refunds". */
export const refundsTriedAgain = (refunds: string): ActionMessages => ({
  success: {
    text: `On their way again: ${refunds}`,
    screenReaderText: `The payment company is asked again: ${refunds}. The page shows how far they are.`,
    icon: SIGN.REFUND,
  },
  failure: { text: `Not tried again: ${refunds}`, icon: SIGN.ALERT },
  unknownOutcome: unsureIfWorked(refunds),
});

export const exploreSaved = (name: string, isShown: boolean): ActionMessages => ({
  success: isShown
    ? {
        text: `Saved: ${name} may be on Explore`,
        screenReaderText: `Saved. Explore shows ${name} within a minute, once your store is checked.`,
      }
    : {
        text: `Off Explore: ${name}`,
        screenReaderText: `${name} is off Explore within a minute. Your link and all tickets keep working.`,
      },
  failure: {
    text: `Not changed: ${name} on Explore`,
    screenReaderText: `Whether Explore shows ${name} was not changed.`,
  },
  unknownOutcome: unsureIfWorked(name),
});

export const dateMoved = (name: string, newDate: string): ActionMessages => ({
  success: {
    text: `Moved: ${name}`,
    screenReaderText: `${name} is now on ${newDate}. Buyers we can write to get an email.`,
  },
  failure: {
    text: `Not moved: ${name}`,
    screenReaderText: `${name} was not moved, and nobody was told anything.`,
  },
  // The same date a second time changes nothing and writes to nobody
  unknownOutcome: unsureIfWorked(name),
});

export const datesAdded = (name: string, count: number): ActionMessages => ({
  success: {
    text: `Added: ${plural(count, 'date')} of ${name}`,
    screenReaderText: `Added: ${plural(count, 'date')} of ${name}. They are drafts until you put them on sale.`,
  },
  failure: { text: `No dates added: ${name}`, screenReaderText: `No dates were added to ${name}.` },
  // Dates that are there already are refused, so nothing is there twice
  unknownOutcome: unsureIfSaved(`more dates of ${name}`),
});
