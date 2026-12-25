import { DAY_MS } from '../constants/durations.ts';
import { NIGHT_ENDS_HOUR } from '../constants/event.ts';
import { RETURN_DAYS } from '../constants/order.ts';

// Every question about when an event is over, or still on sale, starts from one of the first two.

/** When an event ends. As long as nobody said, all we know is when it starts. */
export const endOf = <T>({ startsAt, endsAt }: { startsAt: T; endsAt?: T | null }): T =>
  endsAt ?? startsAt;

/** Until when buyers can buy online: until the event starts, unless it says otherwise. */
export const salesEndOf = <T>({
  startsAt,
  salesEndAt,
}: {
  startsAt: T;
  salesEndAt?: T | null;
}): T => salesEndAt ?? startsAt;

/** Until when somebody who began to buy before an event was moved can give the tickets back. Not longer than until it begins: then it takes place. */
export const returnBy = (movedAt: Date, startsAt: Date): Date =>
  new Date(Math.min(movedAt.getTime() + RETURN_DAYS * DAY_MS, startsAt.getTime()));

/** The date at the venue, and that of the day before while its night still lasts. By the clock on the wall: a night can be an hour longer or shorter. */
const nightOf = (moment: Date | string, timeZone: string): string => {
  const day = dayAt(moment, timeZone);
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(
      new Date(moment),
    ),
  );
  return hour < NIGHT_ENDS_HOUR
    ? new Date(Date.parse(day) - DAY_MS).toISOString().slice(0, 10)
    : day;
};

/** The Swedish way of writing a date is the ISO way. */
const dayAt = (moment: Date | string, timeZone: string) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date(moment));

/** The first and the last day of an event at its venue, as 'YYYY-MM-DD'. A night belongs to the day it began. */
export const daysOf = (
  event: { startsAt: Date | string; endsAt?: Date | string | null },
  timeZone: string,
): { first: string; last: string } => {
  const first = dayAt(event.startsAt, timeZone);
  const last = nightOf(endOf(event), timeZone);
  // Before six in the morning the night of the day before is not over, not even for what begins then
  return { first, last: last > first ? last : first };
};
