import { MOOD, SIGN } from '@/common/constants/moods';
import { WISH_LIST, type WishList } from '@/common/constants/progress';
import type { Says } from '@/common/helpers/operation';
import { type Message, undo } from '@/common/helpers/toast';
import { isUnanswered, messageOf } from '@/common/services/api';

const SEE_SAVED = { words: 'See saved', go: '/tickets#saved' };
const refused = (error: unknown): Message => ({ words: messageOf(error), mark: SIGN.NOTE });

/** What is said about an event that goes onto a list, or off it. `putBack` puts it on again. */
export const wishSays = (
  list: WishList,
  on: boolean,
  name: string,
  putBack: () => Promise<unknown>,
): Says => {
  switch (list) {
    case WISH_LIST.SAVED:
      return on
        ? {
            done: {
              words: `Saved: ${name}`,
              spoken: `${name} is saved. You find it in My tickets.`,
              way: SEE_SAVED,
            },
            failed: refused,
            unsure: {
              words: `We could not tell if it was saved: ${name}`,
              reason: 'Press it again. It is never saved twice.',
            },
          }
        : {
            done: {
              words: `Not saved any more: ${name}`,
              spoken: `${name} is off your list. Undo is at the top of the page.`,
              mark: MOOD.FAREWELL,
              way: undo({
                meanwhile: 'Saving it again',
                run: () => putBack().then(() => ({ words: `Saved again: ${name}` })),
                refused: (error) => ({
                  words: isUnanswered(error)
                    ? 'We could not tell whether it was undone.'
                    : `Not undone. ${messageOf(error)}`,
                  way: SEE_SAVED,
                }),
              }),
            },
            failed: `Still saved: ${name}`,
          };
    case WISH_LIST.WAITS:
      return on
        ? {
            done: {
              words: 'We tell you if tickets come back',
              spoken: `We write to you if tickets for ${name} come back.`,
              mark: MOOD.PATIENCE,
            },
            failed: refused,
            unsure: {
              words: 'We could not tell if you are on the list',
              reason: 'Press it again. You are never on it twice.',
            },
          }
        : {
            done: {
              words: `No more mails: ${name}`,
              spoken: `We do not write to you about ${name} any more.`,
              mark: SIGN.MAIL,
            },
            failed: `We still tell you: ${name}`,
          };
  }
};
