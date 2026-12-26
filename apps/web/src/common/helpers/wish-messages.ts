import { MOOD, SIGN } from '@/common/constants/moods';
import { WISH_LIST, type WishList } from '@/common/constants/progress';
import { undoAction } from '@/common/helpers/toast';
import { messageOf } from '@/common/services/api';
import type { ToastContent, ActionMessages } from '@/common/types/helpers';

const SEE_SAVED = { label: 'See saved', target: '/tickets#saved' };
const refusal = (error: unknown): ToastContent => ({ text: messageOf(error), icon: SIGN.NOTE });

export const wishMessages = (
  list: WishList,
  isAdded: boolean,
  name: string,
  addAgain: () => Promise<unknown>,
): ActionMessages => {
  switch (list) {
    case WISH_LIST.SAVED:
      return isAdded
        ? {
            success: {
              text: `Saved: ${name}`,
              screenReaderText: `${name} is saved. You find it in My tickets.`,
              action: SEE_SAVED,
            },
            failure: refusal,
            unknownOutcome: {
              text: `We could not tell if it was saved: ${name}`,
              reason: 'Press it again. It is never saved twice.',
            },
          }
        : {
            success: {
              text: `Not saved any more: ${name}`,
              screenReaderText: `${name} is off your list. Undo is at the top of the page.`,
              icon: MOOD.FAREWELL,
              action: undoAction({
                progressText: 'Saving it again',
                undo: () => addAgain().then(() => ({ text: `Saved again: ${name}` })),
                whereToLook: SEE_SAVED,
              }),
            },
            failure: `Still saved: ${name}`,
          };
    case WISH_LIST.WAITS:
      return isAdded
        ? {
            success: {
              text: 'We tell you if tickets come back',
              screenReaderText: `We write to you if tickets for ${name} come back.`,
              icon: MOOD.PATIENCE,
            },
            failure: refusal,
            unknownOutcome: {
              text: 'We could not tell if you are on the list',
              reason: 'Press it again. You are never on it twice.',
            },
          }
        : {
            success: {
              text: `No more mails: ${name}`,
              screenReaderText: `We do not write to you about ${name} any more.`,
              icon: SIGN.MAIL,
            },
            failure: `We still tell you: ${name}`,
          };
  }
};
