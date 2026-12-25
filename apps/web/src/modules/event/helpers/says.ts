import { HOLD_ERROR, ROOM_ERROR } from '@kataar/shared';
import { MOOD, SIGN } from '@/common/constants/moods';
import { SOUND } from '@/common/constants/sounds';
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
  HOLD_ERROR.SEATS_UNAVAILABLE,
  HOLD_ERROR.SOLD_OUT,
  HOLD_ERROR.PRICE_CHANGED,
  HOLD_ERROR.TOO_FEW_IN_BATCH,
]);

const hasMost = ({ code, details }: ApiError): boolean =>
  code === HOLD_ERROR.PERSON_LIMIT && details.left === 0;
/** Whoever has the most is led to their tickets, and never asked to try again. */
const seeTickets = (words: string): Message => ({
  words,
  mark: SIGN.NOTE,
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
      mark: MOOD.SAFE,
      sound: SOUND.HOLD,
    };
  },
  failed: (refusal) =>
    hasMost(refusal)
      ? seeTickets('No more tickets were held')
      : { words: 'Nothing is held yet', mark: TOO_LATE.has(refusal.code) ? MOOD.PITY : undefined },
  unsure: {
    words: 'We could not tell if your tickets are held',
    reason:
      'Your tickets may be held already. Press Hold tickets again and we will look. You cannot get them twice.',
  },
});

/** Why there is no hold, as said on the page. */
export const whyNotHeld = (failure: unknown, event: About): Problem => {
  if (isUnanswered(failure)) {
    return { title: 'We could not tell', text: holdSays(event, 0).unsure!.reason, mark: MOOD.OOPS };
  }
  const { code, details } = failure as ApiError;
  switch (code) {
    case HOLD_ERROR.SEATS_UNAVAILABLE:
      return {
        title: 'Nothing is held yet',
        text: 'Someone took a seat you picked a moment before you. The others are still picked. Choose another one, then press Hold tickets again.',
        mark: MOOD.PITY,
      };
    case HOLD_ERROR.SOLD_OUT: {
      const section =
        event.sections.find(({ id }) => id === details.sectionId)?.name ?? 'this section';
      return {
        title: 'Nothing is held yet',
        text: `There are not that many places left in ${section}. Choose fewer, or another section, then press Hold tickets again.`,
        mark: MOOD.PITY,
      };
    }
    case HOLD_ERROR.PERSON_LIMIT:
      if (hasMost(failure as ApiError)) {
        return { text: `${messageOf(failure)} What you picked was not held.`, hasMost: true };
      }
      return {
        title: 'Nothing is held yet',
        text: `${messageOf(failure)} Your places are still picked. Remove some, then press Hold tickets again.`,
      };
    case HOLD_ERROR.TOO_MANY_TICKETS:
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
          mark: MOOD.PATIENCE,
        }
      : {
          words: 'You are in the draw',
          spoken: 'You are in the draw. Your place is shown when sales open.',
          mark: MOOD.PATIENCE,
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
    return { title: 'We could not tell', text: joinSays.unsure!.reason, mark: MOOD.OOPS };
  }
  if ((failure as ApiError).code === ROOM_ERROR.UNAVAILABLE) {
    return {
      title: 'The waiting room does not answer',
      text: 'Press the button again in a moment. If you had joined before, your place is kept.',
      mark: MOOD.OOPS,
    };
  }
  if (hasMost(failure as ApiError)) {
    return { text: messageOf(failure), hasMost: true };
  }
  return { text: messageOf(failure) };
};
