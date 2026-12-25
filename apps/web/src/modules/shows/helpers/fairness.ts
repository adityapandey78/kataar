import type { CheckFigures, FairnessReport } from '@kataar/shared';
import { formatCount, people, plural } from '@/common/helpers/format';

/** From here on, few buyers have each number, and who has many is what matters. */
const MANY = 5;
/** Beyond this the count is a close guess. */
const EXACT = 1_000;

/** What they have, and how many of them there are. */
export const buyerRows = (
  byTickets: FairnessReport['byTickets'],
): [tickets: string, buyers: string][] => {
  const few = byTickets.filter(({ tickets }) => tickets < MANY);
  const many = byTickets.slice(few.length);
  const rows = few.map(({ tickets, buyers }): [string, string] => [
    plural(tickets, 'ticket'),
    plural(buyers, 'buyer'),
  ]);
  if (many.length === 0) {
    return rows;
  }
  return [
    ...rows,
    [
      `${MANY} tickets or more`,
      plural(
        many.reduce((all, { buyers }) => all + buyers, 0),
        'buyer',
      ),
    ],
  ];
};

export const checkWords = ({ asked, through, unchecked }: CheckFigures): string => {
  const stopped = asked - through;
  const outcome =
    stopped === 0 ? 'Everyone got through.' : `${formatCount(stopped)} did not get through.`;
  const without =
    unchecked > 0
      ? ` ${formatCount(unchecked)} ${unchecked === 1 ? 'was' : 'were'} let in without it, because it did not answer.`
      : '';
  return `${asked < EXACT ? '' : 'About '}${people(asked)} came to the check for robots. ${outcome}${without}`;
};

export const waitWords = (waits: NonNullable<FairnessReport['waits']>): string => {
  const half = waits.reduce((all, { people }) => all + people, 0) / 2;
  let cameIn = 0;
  const halfWay = waits.find(({ people }) => (cameIn += people) >= half)!;
  // Whoever came in during minute 0 did so within one
  const within = ({ minutes }: { minutes: number }) => `within ${plural(minutes + 1, 'minute')}`;
  const last = waits.at(-1)!;
  return halfWay === last
    ? `Everyone of the draw who came in did so ${within(last)}.`
    : `Half of those who came in from the draw did so ${within(halfWay)}, and the last ${within(last)}.`;
};
