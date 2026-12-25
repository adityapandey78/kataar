import { daysOf } from '@kataar/shared';

interface When {
  startsAt: Date;
  endsAt: Date | null;
  doorsAt: Date | null;
  timezone: string;
}

/** "Tuesday, 15 January 2030 at 8:00 pm". */
export const inFull = (at: Date, timezone: string): string =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: timezone,
  }).format(at);

/** "15 January". Which of the dates of a series is meant. */
export const dayAndMonth = ({ startsAt, timezone }: Pick<When, 'startsAt' | 'timezone'>): string =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', timeZone: timezone }).format(
    startsAt,
  );

/** The start, the end when it is on another day, and the doors. */
export const whenLines = ({ startsAt, endsAt, doorsAt, timezone }: When): string[] => {
  const { first, last } = daysOf({ startsAt, endsAt }, timezone);
  return [
    inFull(startsAt, timezone),
    ...(endsAt && last > first ? [`Until ${inFull(endsAt, timezone)}`] : []),
    ...(doorsAt
      ? [
          `Doors open ${new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: timezone }).format(doorsAt)}`,
        ]
      : []),
  ];
};

/** Minor units to text, with as many decimals as the currency has (2 for INR, 0 for JPY). */
export const formatMoney = (minor: number, currency: string): string => {
  const format = new Intl.NumberFormat('en-IN', { style: 'currency', currency });
  return format.format(minor / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2));
};
