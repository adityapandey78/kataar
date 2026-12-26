import { MOOD } from '@/common/constants/moods';
import { ROUTE } from '@/common/constants/routes';
import { undoAction } from '@/common/helpers/toast';
import type { ActionMessages, ToastContent } from '@/common/types/helpers';
import {
  notSaved,
  UNDO_IS_AT_TOP,
  undoInForm,
  unsureIfSaved,
} from '@/modules/shows/helpers/message-parts';
import type { WhichDates } from '@/modules/shows/types/services';

/** Unlike `unsureIfWorked` of `message-parts`, it has no words of its own for screen readers. */
const unsureIfLinkWorked = (what: string) => ({
  text: `We could not tell if it worked: ${what}`,
  reason: 'We could not tell whether it worked. Press the button again: that is safe.',
});

export const videoSaved = (name: string): ActionMessages => ({
  success: {
    text: `Video saved: ${name}`,
    screenReaderText: `Saved. Buyers see the video of ${name} within a minute.`,
  },
  ...notSaved(`the video of ${name}`),
});

/** It lies in the storage for another hour, so it can come back as it was. Not when other dates lost theirs too: nobody knows here what those were. */
export const videoRemoved = (
  { id, name }: { id: string; name: string },
  putBack: (() => Promise<unknown>) | null,
): ActionMessages<WhichDates> => ({
  success: (which) => {
    const action =
      which === undefined && putBack
        ? undoAction({
            progressText: 'Putting it back',
            undo: () => putBack().then(() => ({ text: `The video is back: ${name}` })),
            whereToLook: { label: 'Open the event', target: `${ROUTE.EVENTS}/${id}` },
          })
        : undefined;
    return {
      text: `Video taken away: ${name}`,
      screenReaderText: `Buyers no longer see the video of ${name}.${action ? ` ${UNDO_IS_AT_TOP}` : ''}`,
      icon: MOOD.FAREWELL,
      action,
    };
  },
  failure: {
    text: `Not saved: the video of ${name}`,
    screenReaderText: `The video of ${name} was not taken away.`,
  },
  unknownOutcome: unsureIfSaved(`the video of ${name}`),
});

export const videoRemovedFromForm = (putBack: () => void): ToastContent => ({
  text: 'Video taken away',
  screenReaderText: `Video taken away. ${UNDO_IS_AT_TOP}`,
  icon: MOOD.FAREWELL,
  action: undoInForm(putBack, { text: 'The video is back' }),
});

export const greetingLinkMade = (performer: string): ActionMessages => ({
  success: {
    text: `Link made for ${performer}`,
    screenReaderText: `The link for ${performer} is on the page. Copy it now, because it is shown once.`,
  },
  failure: `No link made for ${performer}`,
  unknownOutcome: {
    text: `We could not tell if a link was made for ${performer}`,
    reason:
      'We could not tell whether the link was made. Look at the list: take a link back that you never got, and make a new one.',
  },
});

export const greetingSaved = (performer: string, isShown: boolean): ActionMessages => ({
  success: isShown
    ? {
        text: `Buyers see it: ${performer}`,
        screenReaderText: `Buyers see the greeting from ${performer} within a minute.`,
      }
    : {
        text: `Buyers no longer see it: ${performer}`,
        screenReaderText: `Buyers no longer see the greeting from ${performer}.`,
      },
  failure: `Not saved: the greeting from ${performer}`,
  unknownOutcome: unsureIfLinkWorked(`the greeting from ${performer}`),
});

export const greetingLinkRemoved = (performer: string): ActionMessages => ({
  success: {
    text: `Link taken back: ${performer}`,
    screenReaderText: `The link for ${performer} no longer works.`,
  },
  failure: `The link still works: ${performer}`,
  unknownOutcome: unsureIfLinkWorked(performer),
});

export const greetingDeleted = (performer: string): ActionMessages => ({
  success: { text: `Greeting deleted: ${performer}`, icon: MOOD.FAREWELL },
  failure: `The greeting is still there: ${performer}`,
  unknownOutcome: unsureIfLinkWorked(performer),
});
