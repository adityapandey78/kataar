import type { Preferences } from '@kataar/shared';
import { addDays } from '@/common/helpers/calendar';
import type { DayRange } from '@/common/types/helpers';

/** What a clock on the wall there shows at a moment. */
export const wallClock = (
  moment: string | number,
  timeZone: string,
): { date: string; time: string } => {
  // The Swedish way of writing a date is the ISO way
  const [date = '', time = ''] = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(new Date(moment))
    .split(' ');
  return { date, time };
};

/** The moment a clock on the wall there shows this date and time. */
export const momentAt = (date: string, time: string, timeZone: string): number => {
  const wanted = Date.parse(`${date}T${time}:00Z`);
  const offsetAt = (moment: number) => {
    const shown = wallClock(moment, timeZone);
    return Date.parse(`${shown.date}T${shown.time}:00Z`) - moment;
  };
  // Asked twice, because the first answer may be from the other side of a change to summer time
  const near = wanted - offsetAt(wanted);
  return wanted - offsetAt(near);
};

/** Where this person's clocks are. */
export const zoneOf = ({ timezone }: Preferences): string =>
  timezone ?? new Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Whole days there, as the API asks for a period: from this moment until just before that one. */
export const momentsOf = ({ from, to }: DayRange, timeZone: string) => ({
  from: new Date(momentAt(from, '00:00', timeZone)).toISOString(),
  to: new Date(momentAt(addDays(to, 1), '00:00', timeZone)).toISOString(),
});
