import { EVENT_ERROR } from '@kataar/shared';
import type { Told } from '@/common/components/notice';
import { NOTICE_TONE } from '@/common/constants/looks';
import { MOOD } from '@/common/constants/moods';
import { people } from '@/common/helpers/format';
import { ApiError, isUnanswered } from '@/common/services/api';
import { NEXT_STEP, type NextStep, SAVE_OUTCOME } from '@/modules/shows/constants/save-outcome';
import type { News } from '@/modules/shows/helpers/news';

interface Toned extends Told {
  tone?: typeof NOTICE_TONE.CAREFUL | typeof NOTICE_TONE.FAILED;
}

export interface NewsNotice extends Toned {
  /** The way on, by its words on the button. */
  way?: NextStep;
}

/** What saving an event led to. `opens` is when sales open by themselves, unless they are open. */
export const newsNotice = (news: News, opens: string | null): NewsNotice => {
  switch (news.kind) {
    case SAVE_OUTCOME.DRAFT:
      return {
        mark: MOOD.NOD,
        title: 'Saved as a draft',
        text: 'Buyers cannot see it. When everything is right, put it on sale from here.',
      };
    case SAVE_OUTCOME.CHANGED:
      return {
        mark: MOOD.NOD,
        title: 'Your changes are saved',
        text: 'It is still a draft, so buyers cannot see it. When everything is right, put it on sale from here.',
      };
    case SAVE_OUTCOME.ON_SALE:
      return {
        mark: MOOD.JOY,
        way: NEXT_STEP.COPY_LINK,
        ...(opens === null
          ? { title: 'It is on sale', text: 'Buyers can see it and buy now. Send them the link.' }
          : {
              title: 'Buyers can see it now',
              text: `Sales open by themselves on ${opens}. Send the link before then.`,
            }),
      };
    case SAVE_OUTCOME.NOT_ON_SALE:
      return {
        tone: NOTICE_TONE.FAILED,
        mark: MOOD.OOPS,
        title: 'Saved, but not on sale',
        ...whyNotOnSale(news.error),
      };
  }
};

const whyNotOnSale = (error: unknown): Pick<NewsNotice, 'text' | 'way'> => {
  if (!(error instanceof ApiError) || isUnanswered(error)) {
    return {
      text: 'No answer came from Kataar. Check your connection, then press Put on sale again.',
    };
  }
  switch (error.code) {
    case EVENT_ERROR.STARTS_IN_PAST:
      return {
        text: 'The start time has passed. Choose a later one, then put it on sale. Everything you typed is saved.',
        way: NEXT_STEP.CHANGE_DATE,
      };
    case EVENT_ERROR.CHANGED:
      return {
        text: 'Somebody else changed this event meanwhile. Look at it once more, then put it on sale.',
      };
    default:
      // Not every reason the API gives ends with a full stop
      return {
        text: `${error.message.replace(/\.?$/, '.')} Buyers cannot see the event yet. Everything you typed is saved.`,
        way: NEXT_STEP.CHECK_EVENT,
      };
  }
};

/** Before the waiting room of an event is switched off. `joined` is null while nobody knows how many have. */
export const roomOffNotice = (joined: number | null): Toned => {
  if (joined === 0) {
    return { text: 'Nobody has joined yet, so nobody loses a place.' };
  }
  return {
    tone: NOTICE_TONE.CAREFUL,
    title:
      joined === null
        ? 'People may have joined already'
        : `${people(joined)} ${joined === 1 ? 'has' : 'have'} joined already`,
    text: 'They lose their place in the draw when you save. Everyone can choose at the same time once sales open. To keep the places, switch the waiting room on again.',
  };
};
