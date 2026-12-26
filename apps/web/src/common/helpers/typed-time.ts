import { HOUR_CYCLE, type HourCycle } from '@kataar/shared';
import type { Option } from '@/common/types/helpers';

const STEP_MINUTES = 15;
const twoDigits = (value: number) => String(value).padStart(2, '0');

export const timeInWords = (time: string, hourCycle: HourCycle): string => {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  if (hourCycle === HOUR_CYCLE.TWENTY_FOUR_HOURS) {
    return `${twoDigits(hour)}:${twoDigits(minute)}`;
  }
  return `${hour % 12 || 12}:${twoDigits(minute)} ${hour < 12 ? 'am' : 'pm'}`;
};

/** "7:42" is morning or evening; "19:42" and "7.42pm" are one time. */
export const parseTimes = (typed: string): string[] => {
  const match = /^(\d{1,2})(?:[:. ]?(\d{2}))?\s*([ap])?\.?(?:m\.?)?$/i.exec(typed.trim());
  if (!match) {
    return [];
  }
  const [, hours, minutes = '00', amOrPm] = match;
  const hour = Number(hours);
  if (hour > 23 || Number(minutes) > 59) {
    return [];
  }
  const at = (value: number) => `${twoDigits(value)}:${minutes}`;
  const morning = at(hour % 12);
  const evening = at((hour % 12) + 12);
  const isOnTwelveHourClock = hour >= 1 && hour <= 12;
  if (amOrPm) {
    const time = amOrPm.toLowerCase() === 'p' ? evening : morning;
    return isOnTwelveHourClock ? [time] : [];
  }
  // Most events start in the evening, so that reading comes first
  const canBeEither = isOnTwelveHourClock && !hours!.startsWith('0');
  return canBeEither ? [evening, morning] : [at(hour)];
};

const quarterHours = (): string[] =>
  Array.from({ length: (24 * 60) / STEP_MINUTES }, (_, step) => {
    const minutes = step * STEP_MINUTES;
    return `${twoDigits(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}`;
  });

export const timeOptions = (typed: string, hourCycle: HourCycle): Option[] => {
  const times = typed.trim() ? parseTimes(typed) : quarterHours();
  return times.map((time) => ({ value: time, label: timeInWords(time, hourCycle) }));
};
