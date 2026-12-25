import { eventDate, formatDay, plural } from '@/common/helpers/format';
import type { Says } from '@/common/helpers/operation';
import type { Message } from '@/common/helpers/toast';
import { ApiError, isUnanswered, messageOf } from '@/common/services/api';
import type { EventDetails } from '@/common/types/event';
import type { Problem } from '@/modules/event/types';

type About = Pick<EventDetails, 'name' | 'venue'> & {
  sections: Pick<EventDetails['sections'][number], 'id' | 'name'>[];
};

/** Somebody else was a moment faster. */
const TOO_LATE: ReadonlySet<string | null> = new Set([
  'hold.seats_unavailable',
  'hold.sold_out',
  'hold.price_changed',
  'hold.too_few_in_batch',
]);

const hasMost = ({ code, details }: ApiError): boolean =>
  code === 'hold.person_limit' && details.left === 0;
/** Whoever has the most is led to their tickets, and never asked to try again. */
const seeTickets = (words: string): Message => ({
  words,
  mark: 'note',
  way: { words: 'My tickets', go: '/tickets' },
});

/** Another date of the series did not come, so the page is still about this one. */
export const dateSays = ({
  startsAt,
  venue,
}: Pick<EventDetails, 'startsAt' | 'venue'>): Pick<Says, 'failed'> &
  Required<Pick<Says, 'unsure'>> => {
  const words = `That date did not load. This is still ${formatDay(startsAt, venue.timezone)}`;
  return { failed: words, unsure: { words, reason: 'Press the date again.' } };
};

export const holdSays = ({ name, venue }: About, count: number): Says<string> => ({
  done: (until) => {
    const { time } = eventDate(until, venue.timezone);
    return {
      words: `${plural(count, 'ticket')} held for you until ${time}`,
      spoken: `${plural(count, 'ticket')} for ${name} ${count === 1 ? 'is' : 'are'} held for you until ${time}.`,
      mark: 'safe',
      sound: 'hold',
    };
  },
  failed: (refusal) =>
    hasMost(refusal)
      ? seeTickets('No more tickets were held')
      : { words: 'Nothing is held yet', mark: TOO_LATE.has(refusal.code) ? 'pity' : undefined },
  unsure: {
    words: 'We could not tell if your tickets are held',
    reason:
      'Your tickets may be held already. Press Hold tickets again and we will look. You cannot get them twice.',
  },
});

/** Why there is no hold, as said on the page. */
export const whyNotHeld = (failure: unknown, event: About): Problem => {
  if (isUnanswered(failure)) {
    return { title: 'We could not tell', text: holdSays(event, 0).unsure!.reason, mark: 'oops' };
  }
  const { code, details } = failure as ApiError;
  switch (code) {
    case 'hold.seats_unavailable':
      return {
        title: 'Nothing is held yet',
        text: 'Someone took a seat you picked a moment before you. The others are still picked. Choose another one, then press Hold tickets again.',
        mark: 'pity',
      };
    case 'hold.sold_out': {
      const section =
        event.sections.find(({ id }) => id === details.sectionId)?.name ?? 'this section';
      return {
        title: 'Nothing is held yet',
        text: `There are not that many places left in ${section}. Choose fewer, or another section, then press Hold tickets again.`,
        mark: 'pity',
      };
    }
    case 'hold.person_limit':
      if (hasMost(failure as ApiError)) {
        return { text: `${messageOf(failure)} What you picked was not held.`, hasMost: true };
      }
      return {
        title: 'Nothing is held yet',
        text: `${messageOf(failure)} Your places are still picked. Remove some, then press Hold tickets again.`,
      };
    case 'hold.too_many_tickets':
      return { text: `${messageOf(failure)} Nothing is held yet.` };
    default:
      return { text: messageOf(failure) };
  }
};

/** `done` is asked whether sales are open. */
export const joinSays: Says<boolean> = {
  done: (open) =>
    open
      ? {
          words: 'You are in line',
          spoken: 'You are in line. This page shows your place.',
          mark: 'patience',
        }
      : {
          words: 'You are in the draw',
          spoken: 'You are in the draw. Your place is shown when sales open.',
          mark: 'patience',
        },
  failed: (refusal) =>
    hasMost(refusal) ? seeTickets('You have not joined') : 'You have not joined yet',
  unsure: {
    words: 'We could not tell if you have joined',
    reason:
      'You may be in the waiting room already. Press the button again: you get the same place, never a second one.',
  },
};

export const whyNotJoined = (failure: unknown): Problem => {
  if (isUnanswered(failure)) {
    return { title: 'We could not tell', text: joinSays.unsure!.reason, mark: 'oops' };
  }
  if ((failure as ApiError).code === 'room.unavailable') {
    return {
      title: 'The waiting room does not answer',
      text: 'Press the button again in a moment. If you had joined before, your place is kept.',
      mark: 'oops',
    };
  }
  if (hasMost(failure as ApiError)) {
    return { text: messageOf(failure), hasMost: true };
  }
  return { text: messageOf(failure) };
};
