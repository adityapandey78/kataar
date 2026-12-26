import { HOLD_ERROR, ROOM_ERROR } from '@kataar/shared';
import { MOOD, SIGN } from '@/common/constants/moods';
import { ROUTE } from '@/common/constants/routes';
import { SOUND } from '@/common/constants/sounds';
import { eventDate, formatDay, plural } from '@/common/helpers/format';
import { ApiError, isOutcomeUnknown, messageOf, codeOf } from '@/common/services/api';
import type { EventDetails } from '@/common/types/event';
import type { ToastContent, ActionMessages } from '@/common/types/helpers';
import type { Problem } from '@/modules/event/types/event';
import type { HoldableEvent } from '@/modules/event/types/helpers';

const TAKEN_BY_OTHERS: ReadonlySet<string | null> = new Set([
  HOLD_ERROR.SEATS_UNAVAILABLE,
  HOLD_ERROR.SOLD_OUT,
  HOLD_ERROR.PRICE_CHANGED,
  HOLD_ERROR.TOO_FEW_IN_BATCH,
]);

const hasReachedPersonLimit = ({ code, details }: ApiError): boolean =>
  code === HOLD_ERROR.PERSON_LIMIT && details.left === 0;

/** Whoever has the most is led to their tickets, and never asked to try again. */
const linkToTickets = (text: string): ToastContent => ({
  text,
  icon: SIGN.NOTE,
  action: { label: 'My tickets', target: ROUTE.MY_TICKETS },
});

export const dateMessages = ({
  startsAt,
  venue,
}: Pick<EventDetails, 'startsAt' | 'venue'>): Pick<ActionMessages, 'failure'> &
  Required<Pick<ActionMessages, 'unknownOutcome'>> => {
  const text = `That date did not load. This is still ${formatDay(startsAt, venue.timezone)}`;
  return { failure: text, unknownOutcome: { text, reason: 'Press the date again.' } };
};

export const holdMessages = (
  { name, venue }: HoldableEvent,
  count: number,
): ActionMessages<string> => ({
  success: (until) => {
    const { time } = eventDate(until, venue.timezone);
    return {
      text: `${plural(count, 'ticket')} held for you until ${time}`,
      screenReaderText: `${plural(count, 'ticket')} for ${name} ${count === 1 ? 'is' : 'are'} held for you until ${time}.`,
      icon: MOOD.SAFE,
      sound: SOUND.HOLD,
    };
  },
  failure: (refusal) =>
    hasReachedPersonLimit(refusal)
      ? linkToTickets('No more tickets were held')
      : {
          text: 'Nothing is held yet',
          icon: TAKEN_BY_OTHERS.has(refusal.code) ? MOOD.PITY : undefined,
        },
  unknownOutcome: {
    text: 'We could not tell if your tickets are held',
    reason:
      'Your tickets may be held already. Press Hold tickets again and we will look. You cannot get them twice.',
  },
});

export const explainHoldFailure = (failure: unknown, event: HoldableEvent): Problem => {
  if (isOutcomeUnknown(failure)) {
    return {
      title: 'We could not tell',
      text: holdMessages(event, 0).unknownOutcome!.reason,
      icon: MOOD.OOPS,
    };
  }
  const { code, details } = failure as ApiError;
  switch (code) {
    case HOLD_ERROR.SEATS_UNAVAILABLE:
      return {
        title: 'Nothing is held yet',
        text: 'Someone took a seat you picked a moment before you. The others are still picked. Choose another one, then press Hold tickets again.',
        icon: MOOD.PITY,
      };
    case HOLD_ERROR.SOLD_OUT: {
      const section =
        event.sections.find(({ id }) => id === details.sectionId)?.name ?? 'this section';
      return {
        title: 'Nothing is held yet',
        text: `There are not that many places left in ${section}. Choose fewer, or another section, then press Hold tickets again.`,
        icon: MOOD.PITY,
      };
    }
    case HOLD_ERROR.PERSON_LIMIT:
      if (hasReachedPersonLimit(failure as ApiError)) {
        return {
          text: `${messageOf(failure)} What you picked was not held.`,
          hasReachedPersonLimit: true,
        };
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

export const joinMessages: ActionMessages<boolean> = {
  success: (areSalesOpen) =>
    areSalesOpen
      ? {
          text: 'You are in the queue',
          screenReaderText: 'You are in the queue. This page shows your place.',
          icon: MOOD.PATIENCE,
        }
      : {
          text: 'You are in the draw',
          screenReaderText: 'You are in the draw. Your place is shown when sales open.',
          icon: MOOD.PATIENCE,
        },
  failure: (refusal) =>
    hasReachedPersonLimit(refusal)
      ? linkToTickets('You have not joined')
      : 'You have not joined yet',
  unknownOutcome: {
    text: 'We could not tell if you have joined',
    reason:
      'You may be in the waiting room already. Press the button again: you get the same place, never a second one.',
  },
};

export const explainJoinFailure = (failure: unknown): Problem => {
  if (isOutcomeUnknown(failure)) {
    return {
      title: 'We could not tell',
      text: joinMessages.unknownOutcome!.reason,
      icon: MOOD.OOPS,
    };
  }
  if (codeOf(failure) === ROOM_ERROR.UNAVAILABLE) {
    return {
      title: 'The waiting room does not answer',
      text: 'Press the button again in a moment. If you had joined before, your place is kept.',
      icon: MOOD.OOPS,
    };
  }
  if (hasReachedPersonLimit(failure as ApiError)) {
    return { text: messageOf(failure), hasReachedPersonLimit: true };
  }
  return { text: messageOf(failure) };
};
