import { EVENT_ERROR, MOVE_NOTICE_HOURS, RETURN_DAYS } from '@kataar/shared';
import { formatDayTime, plural } from '@/common/helpers/format';
import { ApiError, messageOf } from '@/common/services/api';

/** Everybody we can write to who has a ticket for the date, or a pass for its whole series. */
export interface Concerned {
  people: number;
  passHolders: number;
  /** Orders that were paid at the box office. Not everybody leaves an address there. */
  outside: { count: number };
}

/** What a new date means for others, before it is saved. `keepsBatches`: some have still to open or end, at times that buyers have read. */
export const moveWords = (
  concerned: Concerned,
  from: string,
  to: string,
  keepsBatches: boolean,
): string => {
  return `From ${from} to ${to}. ${whoIsTold(concerned)}${keepsBatches ? ' Batches open and end when they were to.' : ''}`;
};

const whoIsTold = ({ people, passHolders, outside }: Concerned): string => {
  const atTheDoor =
    outside.count > 0
      ? ' Whoever bought at the box office asks you for their money, and those who left no address there hear of it only from you.'
      : '';
  if (people + passHolders === 0) {
    return `There is nobody we can write to.${atTheDoor}`;
  }
  const withTickets = people > 0 ? `${plural(people, 'buyer')} with tickets` : '';
  const withPass = passHolders > 0 ? `${plural(passHolders, 'buyer')} with a pass` : '';
  const who = [withTickets, withPass].filter(Boolean).join(' and ');
  const back =
    people > 0
      ? ` For ${RETURN_DAYS} days, or until it starts, ${people === 1 ? 'the one with tickets' : 'those with tickets'} can give them back for the full price.`
      : '';
  return `We write to ${who} at once, with the old and the new date.${back}${atTheDoor} An email that is sent cannot be taken back.`;
};

/** Why an event cannot move there, as far as this page can know. */
export const whyNoMove = (from: string, to: string, now: number): string | null => {
  if (from === to) {
    return 'It starts then already. Choose another day or another time.';
  }
  const isTooSoon =
    Date.parse(to) < Date.parse(from) && Date.parse(to) - now < MOVE_NOTICE_HOURS * 3_600_000;
  return isTooSoon
    ? `Buyers need ${MOVE_NOTICE_HOURS} hours to hear that it starts earlier. Choose a later time.`
    : null;
};

export const whyNotMoved = (error: unknown, timezone: string): string =>
  error instanceof ApiError && error.code === EVENT_ERROR.MOVED_TOO_OFTEN
    ? `Everybody with a ticket got an email each of the last times it was moved. You can move it again on ${formatDayTime(String(error.details.againAt), timezone)}.`
    : messageOf(error);
