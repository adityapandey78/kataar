import { HOUR_CYCLE, type Preferences } from '@kataar/shared';

const splitWhen = (iso: string, { timezone, hourCycle }: Preferences) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    ...(timezone && { timeZone: timezone }),
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: hourCycle === HOUR_CYCLE.TWENTY_FOUR_HOURS ? '2-digit' : 'numeric',
    minute: '2-digit',
    hourCycle,
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? '';
  const clock = `${part('hour')}:${part('minute')}`;
  return {
    date: `${part('day')} ${part('month').slice(0, 3)} ${part('year')}`,
    clock:
      hourCycle === HOUR_CYCLE.TWENTY_FOUR_HOURS
        ? clock
        : `${clock} ${part('dayPeriod').toLowerCase()}`,
  };
};

/** For event times use the venue's timezone instead (`format.ts`). */
export const formatWhen = (iso: string, preferences: Preferences): string => {
  const { date, clock } = splitWhen(iso, preferences);
  return `${date}, ${clock}`;
};

export const formatClock = (iso: string, preferences: Preferences): string =>
  splitWhen(iso, preferences).clock;
