import { EVENT_ERROR } from '@kataar/shared';
import { NOTICE_TONE } from '@/common/constants/looks';
import { MOOD } from '@/common/constants/moods';
import { people } from '@/common/helpers/format';
import { ApiError, isOutcomeUnknown } from '@/common/services/api';
import { NEXT_STEP, SAVE_OUTCOME } from '@/modules/shows/constants/save-outcome';
import type { SaveOutcome, SaveOutcomeNotice, NoticeWithTone } from '@/modules/shows/types/helpers';

/** `opening` is when sales open by themselves, unless they are open. */
export const saveOutcomeNotice = (
  outcome: SaveOutcome,
  opening: string | null,
): SaveOutcomeNotice => {
  switch (outcome.kind) {
    case SAVE_OUTCOME.DRAFT:
      return {
        icon: MOOD.NOD,
        title: 'Saved as a draft',
        text: 'Buyers cannot see it. When everything is right, put it on sale from here.',
      };
    case SAVE_OUTCOME.CHANGED:
      return {
        icon: MOOD.NOD,
        title: 'Your changes are saved',
        text: 'It is still a draft, so buyers cannot see it. When everything is right, put it on sale from here.',
      };
    case SAVE_OUTCOME.ON_SALE:
      return {
        icon: MOOD.JOY,
        action: NEXT_STEP.COPY_LINK,
        ...(opening === null
          ? { title: 'It is on sale', text: 'Buyers can see it and buy now. Send them the link.' }
          : {
              title: 'Buyers can see it now',
              text: `Sales open by themselves on ${opening}. Send the link before then.`,
            }),
      };
    case SAVE_OUTCOME.NOT_ON_SALE:
      return {
        tone: NOTICE_TONE.FAILED,
        icon: MOOD.OOPS,
        title: 'Saved, but not on sale',
        ...notOnSaleReason(outcome.error),
      };
  }
};

const notOnSaleReason = (error: unknown): Pick<SaveOutcomeNotice, 'text' | 'action'> => {
  if (!(error instanceof ApiError) || isOutcomeUnknown(error)) {
    return {
      text: 'No answer came from Kataar. Check your connection, then press Put on sale again.',
    };
  }
  switch (error.code) {
    case EVENT_ERROR.STARTS_IN_PAST:
      return {
        text: 'The start time has passed. Choose a later one, then put it on sale. Everything you typed is saved.',
        action: NEXT_STEP.CHANGE_DATE,
      };
    case EVENT_ERROR.CHANGED:
      return {
        text: 'Somebody else changed this event meanwhile. Look at it once more, then put it on sale.',
      };
    default:
      // Not every reason the API gives ends with a full stop
      return {
        text: `${error.message.replace(/\.?$/, '.')} Buyers cannot see the event yet. Everything you typed is saved.`,
        action: NEXT_STEP.CHECK_EVENT,
      };
  }
};

/** Before the waiting room of an event is switched off. `joinedCount` is null while nobody knows it. */
export const waitingRoomOffNotice = (joinedCount: number | null): NoticeWithTone => {
  if (joinedCount === 0) {
    return { text: 'Nobody has joined yet, so nobody loses a place.' };
  }
  return {
    tone: NOTICE_TONE.CAREFUL,
    title:
      joinedCount === null
        ? 'People may have joined already'
        : `${people(joinedCount)} ${joinedCount === 1 ? 'has' : 'have'} joined already`,
    text: 'They lose their place in the draw when you save. Everyone can choose at the same time once sales open. To keep the places, switch the waiting room on again.',
  };
};
