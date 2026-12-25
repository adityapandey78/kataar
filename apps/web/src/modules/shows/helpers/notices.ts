import type { Told } from '@/common/components/notice';
import { people } from '@/common/helpers/format';
import { ApiError, isUnanswered } from '@/common/services/api';
import type { News } from '@/modules/shows/helpers/news';

interface Toned extends Told {
  tone?: 'careful' | 'failed';
}

export interface NewsNotice extends Toned {
  /** The way on, by its words on the button. */
  way?: 'Copy link' | 'Change the date' | 'Check the event';
}

/** What saving an event led to. `opens` is when sales open by themselves, unless they are open. */
export const newsNotice = (news: News, opens: string | null): NewsNotice => {
  switch (news.kind) {
    case 'draft':
      return {
        mark: 'nod',
        title: 'Saved as a draft',
        text: 'Buyers cannot see it. When everything is right, put it on sale from here.',
      };
    case 'changed':
      return {
        mark: 'nod',
        title: 'Your changes are saved',
        text: 'It is still a draft, so buyers cannot see it. When everything is right, put it on sale from here.',
      };
    case 'on_sale':
      return {
        mark: 'joy',
        way: 'Copy link',
        ...(opens === null
          ? { title: 'It is on sale', text: 'Buyers can see it and buy now. Send them the link.' }
          : {
              title: 'Buyers can see it now',
              text: `Sales open by themselves on ${opens}. Send the link before then.`,
            }),
      };
    case 'not_on_sale':
      return {
        tone: 'failed',
        mark: 'oops',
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
    case 'event.starts_in_past':
      return {
        text: 'The start time has passed. Choose a later one, then put it on sale. Everything you typed is saved.',
        way: 'Change the date',
      };
    case 'event.changed':
      return {
        text: 'Somebody else changed this event meanwhile. Look at it once more, then put it on sale.',
      };
    default:
      // Not every reason the API gives ends with a full stop
      return {
        text: `${error.message.replace(/\.?$/, '.')} Buyers cannot see the event yet. Everything you typed is saved.`,
        way: 'Check the event',
      };
  }
};

/** Before the waiting room of an event is switched off. `joined` is null while nobody knows how many have. */
export const roomOffNotice = (joined: number | null): Toned => {
  if (joined === 0) {
    return { text: 'Nobody has joined yet, so nobody loses a place.' };
  }
  return {
    tone: 'careful',
    title:
      joined === null
        ? 'People may have joined already'
        : `${people(joined)} ${joined === 1 ? 'has' : 'have'} joined already`,
    text: 'They lose their place in the draw when you save. Everyone can choose at the same time once sales open. To keep the places, switch the waiting room on again.',
  };
};
