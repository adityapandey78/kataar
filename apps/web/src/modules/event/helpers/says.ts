import type { Told } from '@/common/components/notice';
import { eventDate, plural } from '@/common/helpers/format';
import type { Says } from '@/common/helpers/operation';
import { ApiError, isUnanswered, messageOf } from '@/common/services/api';
import type { EventDetails } from '@/common/types/event';

type About = Pick<EventDetails, 'name' | 'venue'> & { sections: Pick<EventDetails['sections'][number], 'id' | 'name'>[] };

/** Somebody else was a moment faster. */
const TOO_LATE: ReadonlySet<string | null> = new Set(['hold.seats_unavailable', 'hold.sold_out']);

export const holdSays = ({ name, venue }: About, count: number): Says<string> => ({
  done: (until) => {
    const { time } = eventDate(until, venue.timezone);
    return { words: `${plural(count, 'ticket')} held for you until ${time}`, spoken: `${plural(count, 'ticket')} for ${name} ${count === 1 ? 'is' : 'are'} held for you until ${time}.`, mark: 'safe', sound: 'hold' };
  },
  failed: ({ code }) => ({ words: 'Nothing is held yet', mark: TOO_LATE.has(code) ? 'pity' : undefined }),
  unsure: { words: 'We could not tell if your tickets are held', reason: 'Your tickets may be held already. Press Hold tickets again and we will look. You cannot get them twice.' },
});

/** Why there is no hold, as said on the page. */
export function whyNotHeld(failure: unknown, event: About): Told {
  if (isUnanswered(failure)) return { title: 'We could not tell', text: holdSays(event, 0).unsure!.reason, mark: 'oops' };
  const { code, details } = failure as ApiError;
  switch (code) {
    case 'hold.seats_unavailable':
      return { title: 'Nothing is held yet', text: 'Someone took a seat you picked a moment before you. The others are still picked. Choose another one, then press Hold tickets again.', mark: 'pity' };
    case 'hold.sold_out': {
      const section = event.sections.find(({ id }) => id === details.sectionId)?.name ?? 'this section';
      return { title: 'Nothing is held yet', text: `There are not that many places left in ${section}. Choose fewer, or another section, then press Hold tickets again.`, mark: 'pity' };
    }
    case 'hold.too_many_tickets':
      return { text: `${messageOf(failure)} Nothing is held yet.` };
    default:
      return { text: messageOf(failure) };
  }
}

/** `done` is asked whether sales are open. */
export const joinSays: Says<boolean> = {
  done: (open) => (open ? { words: 'You are in line', spoken: 'You are in line. This page shows your place.', mark: 'patience' } : { words: 'You are in the draw', spoken: 'You are in the draw. Your place is shown when sales open.', mark: 'patience' }),
  failed: 'You have not joined yet',
  unsure: { words: 'We could not tell if you have joined', reason: 'You may be in the waiting room already. Press the button again: you get the same place, never a second one.' },
};

export function whyNotJoined(failure: unknown): Told {
  if (isUnanswered(failure)) return { title: 'We could not tell', text: joinSays.unsure!.reason, mark: 'oops' };
  if ((failure as ApiError).code === 'room.unavailable') return { title: 'The waiting room does not answer', text: 'Press the button again in a moment. If you had joined before, your place is kept.', mark: 'oops' };
  return { text: messageOf(failure) };
}
