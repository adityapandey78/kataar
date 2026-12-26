import { EVENT_ERROR, HOUR_MS, MOVE_NOTICE_HOURS, RETURN_DAYS } from '@kataar/shared';
import { formatDayTime, plural } from '@/common/helpers/format';
import { ApiError, messageOf } from '@/common/services/api';
import type { PeopleToNotify } from '@/modules/shows/types/helpers';

/** `keepsBatches`: some have still to open or end, at times that buyers have read. */
export const moveQuestionText = (
  peopleToNotify: PeopleToNotify,
  from: string,
  to: string,
  keepsBatches: boolean,
): string => {
  const batches = keepsBatches ? ' Batches open and end when they were to.' : '';
  return `From ${from} to ${to}. ${notifiedPeopleText(peopleToNotify)}${batches}`;
};

const notifiedPeopleText = ({ people, passHolders, outside }: PeopleToNotify): string => {
  const boxOffice =
    outside.count > 0
      ? ' Whoever bought at the box office asks you for their money, and those who left no address there hear of it only from you.'
      : '';
  if (people + passHolders === 0) {
    return `There is nobody we can write to.${boxOffice}`;
  }
  const buyers = [
    people > 0 && `${plural(people, 'buyer')} with tickets`,
    passHolders > 0 && `${plural(passHolders, 'buyer')} with a pass`,
  ];
  const returns =
    people > 0
      ? ` For ${RETURN_DAYS} days, or until it starts, ${people === 1 ? 'the one with tickets' : 'those with tickets'} can give them back for the full price.`
      : '';
  return `We write to ${buyers.filter(Boolean).join(' and ')} at once, with the old and the new date.${returns}${boxOffice} An email that is sent cannot be taken back.`;
};

export const moveProblem = (from: string, to: string, now: number): string | null => {
  if (from === to) {
    return 'It starts then already. Choose another day or another time.';
  }
  const startsEarlier = Date.parse(to) < Date.parse(from);
  const isTooSoon = Date.parse(to) - now < MOVE_NOTICE_HOURS * HOUR_MS;
  return startsEarlier && isTooSoon
    ? `Buyers need ${MOVE_NOTICE_HOURS} hours to hear that it starts earlier. Choose a later time.`
    : null;
};

export const moveErrorText = (error: unknown, timezone: string): string =>
  error instanceof ApiError && error.code === EVENT_ERROR.MOVED_TOO_OFTEN
    ? `Everybody with a ticket got an email each of the last times it was moved. You can move it again on ${formatDayTime(String(error.details.againAt), timezone)}.`
    : messageOf(error);
