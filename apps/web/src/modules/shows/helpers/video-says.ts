import { MOOD } from '@/common/constants/moods';
import { ROUTE } from '@/common/constants/routes';
import { toast, undo } from '@/common/helpers/toast';
import { isUnanswered, messageOf } from '@/common/services/api';
import type { Message, Says } from '@/common/types/helpers';
import type { WhichDates } from '@/modules/shows/types/services';

// What a toast says after each operation on the video of an event and on the greetings of its performers

const unsureIfSaved = (what: string) => ({
  words: `We could not tell if it was saved: ${what}`,
  reason: 'We could not tell whether it was saved. Press Save again: that is safe.',
});
const unsureIfWorked = (what: string) => ({
  words: `We could not tell if it worked: ${what}`,
  reason: 'We could not tell whether it worked. Press the button again: that is safe.',
});

export const videoSaved = (name: string): Says => ({
  done: {
    words: `Video saved: ${name}`,
    spoken: `Saved. Buyers see the video of ${name} within a minute.`,
  },
  failed: {
    words: `Not saved: the video of ${name}`,
    spoken: `The video of ${name} was not saved.`,
  },
  unsure: unsureIfSaved(`the video of ${name}`),
});

/** It lies in the storage for another hour, so it can come back as it was. Not when other dates lost theirs too: nobody knows here what those were. */
export const videoTakenAway = (
  { id, name }: { id: string; name: string },
  putBack: (() => Promise<unknown>) | null,
): Says<WhichDates> => ({
  done: (which) => {
    const way =
      which === undefined && putBack
        ? undo({
            meanwhile: 'Putting it back',
            run: () => putBack().then(() => ({ words: `The video is back: ${name}` })),
            refused: (error) => ({
              words: isUnanswered(error)
                ? 'We could not tell whether it was undone.'
                : `Not undone. ${messageOf(error)}`,
              way: { words: 'Open the event', go: `${ROUTE.EVENTS}/${id}` },
            }),
          })
        : undefined;
    return {
      words: `Video taken away: ${name}`,
      spoken: `Buyers no longer see the video of ${name}.${way ? ' Undo is at the top of the page.' : ''}`,
      mark: MOOD.FAREWELL,
      way,
    };
  },
  failed: {
    words: `Not saved: the video of ${name}`,
    spoken: `The video of ${name} was not taken away.`,
  },
  unsure: unsureIfSaved(`the video of ${name}`),
});

/** In a form that is not saved yet, so it goes back in the same moment. */
export const videoLeftOut = (putBack: () => void): Message => ({
  words: 'Video taken away',
  spoken: 'Video taken away. Undo is at the top of the page.',
  mark: MOOD.FAREWELL,
  way: {
    words: 'Undo',
    go: () => {
      putBack();
      toast('The video is back');
    },
  },
});

export const linkMade = (performer: string): Says => ({
  done: {
    words: `Link made for ${performer}`,
    spoken: `The link for ${performer} is on the page. Copy it now, because it is shown once.`,
  },
  failed: `No link made for ${performer}`,
  unsure: {
    words: `We could not tell if a link was made for ${performer}`,
    reason:
      'We could not tell whether the link was made. Look at the list: take a link back that you never got, and make a new one.',
  },
});

export const greetingSaved = (performer: string, shown: boolean): Says => ({
  done: shown
    ? {
        words: `Buyers see it: ${performer}`,
        spoken: `Buyers see the greeting from ${performer} within a minute.`,
      }
    : {
        words: `Buyers no longer see it: ${performer}`,
        spoken: `Buyers no longer see the greeting from ${performer}.`,
      },
  failed: `Not saved: the greeting from ${performer}`,
  unsure: unsureIfWorked(`the greeting from ${performer}`),
});

export const linkTakenBack = (performer: string): Says => ({
  done: {
    words: `Link taken back: ${performer}`,
    spoken: `The link for ${performer} no longer works.`,
  },
  failed: `The link still works: ${performer}`,
  unsure: unsureIfWorked(performer),
});

export const greetingDeleted = (performer: string): Says => ({
  done: { words: `Greeting deleted: ${performer}`, mark: MOOD.FAREWELL },
  failed: `The greeting is still there: ${performer}`,
  unsure: unsureIfWorked(performer),
});
