import type { CheckFigures, FairnessReport } from '@kataar/shared';
import { formatCount, people, plural } from '@/common/helpers/format';

/** From here on, few buyers have each number, and who has many is what matters. */
const TOGETHER_FROM_TICKETS = 5;
/** From here on the count is a close guess. */
const APPROXIMATE_FROM = 1_000;

export const toBuyerRows = (
  byTickets: FairnessReport['byTickets'],
): [tickets: string, buyers: string][] => {
  const rows = byTickets
    .filter(({ tickets }) => tickets < TOGETHER_FROM_TICKETS)
    .map(({ tickets, buyers }): [string, string] => [
      plural(tickets, 'ticket'),
      plural(buyers, 'buyer'),
    ]);
  const withMany = byTickets.filter(({ tickets }) => tickets >= TOGETHER_FROM_TICKETS);
  if (withMany.length === 0) {
    return rows;
  }
  const buyersWithMany = withMany.reduce((sum, { buyers }) => sum + buyers, 0);
  return [...rows, [`${TOGETHER_FROM_TICKETS} tickets or more`, plural(buyersWithMany, 'buyer')]];
};

export const robotCheckText = ({ asked, through, unchecked }: CheckFigures): string => {
  const stopped = asked - through;
  const outcome =
    stopped === 0 ? 'Everyone got through.' : `${formatCount(stopped)} did not get through.`;
  const without =
    unchecked > 0
      ? ` ${formatCount(unchecked)} ${unchecked === 1 ? 'was' : 'were'} let in without it, because it did not answer.`
      : '';
  return `${asked < APPROXIMATE_FROM ? '' : 'About '}${people(asked)} came to the check for robots. ${outcome}${without}`;
};

export const waitingTimesText = (waits: NonNullable<FairnessReport['waits']>): string => {
  const lastWait = waits.at(-1)!;
  const medianWait = findMedianWait(waits);
  return medianWait === lastWait
    ? `Everyone of the draw who came in did so ${withinMinutes(lastWait)}.`
    : `Half of those who came in from the draw did so ${withinMinutes(medianWait)}, and the last ${withinMinutes(lastWait)}.`;
};

const findMedianWait = (waits: NonNullable<FairnessReport['waits']>) => {
  const half = waits.reduce((sum, wait) => sum + wait.people, 0) / 2;
  let cameIn = 0;
  return waits.find((wait) => {
    cameIn += wait.people;
    return cameIn >= half;
  })!;
};

/** Whoever came in during minute 0 did so within one. */
const withinMinutes = ({ minutes }: { minutes: number }) =>
  `within ${plural(minutes + 1, 'minute')}`;
