import { HOUR_CYCLE, type HourCycle } from '@kataar/shared';
import type { Option } from '@/common/helpers/listbox';

const STEP_MINUTES = 15;
const two = (value: number) => String(value).padStart(2, '0');

/** '19:30' as this person reads clocks: "7:30 pm" or "19:30". */
export const timeInWords = (time: string, hourCycle: HourCycle): string => {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  if (hourCycle === HOUR_CYCLE.TWENTY_FOUR_HOURS) {
    return `${two(hour)}:${two(minute)}`;
  }
  return `${hour % 12 || 12}:${two(minute)} ${hour < 12 ? 'am' : 'pm'}`;
};

/** Every time that what was typed can mean. "7:42" is morning or evening; "19:42" and "7.42pm" are one time. */
export const timesMeant = (typed: string): string[] => {
  const match = /^(\d{1,2})(?:[:. ]?(\d{2}))?\s*([ap])?\.?(?:m\.?)?$/i.exec(typed.trim());
  if (!match) {
    return [];
  }
  const [, hours, minutes = '00', half] = match;
  const hour = Number(hours);
  if (hour > 23 || Number(minutes) > 59) {
    return [];
  }
  const at = (value: number) => `${two(value)}:${minutes}`;
  if (half) {
    return hour >= 1 && hour <= 12 ? [at((hour % 12) + (half.toLowerCase() === 'p' ? 12 : 0))] : [];
  }
  // Most events start in the evening, so that reading comes first
  return hour >= 1 && hour <= 12 && !hours!.startsWith('0')
    ? [at((hour % 12) + 12), at(hour % 12)]
    : [at(hour)];
};

/** The day in steps of a quarter of an hour, or what was typed, to the minute. */
export const timeOptions = (typed: string, hourCycle: HourCycle): Option[] => {
  const times = typed.trim()
    ? timesMeant(typed)
    : Array.from(
        { length: (24 * 60) / STEP_MINUTES },
        (_, i) => `${two(Math.floor((i * STEP_MINUTES) / 60))}:${two((i * STEP_MINUTES) % 60)}`,
      );
  return times.map((time) => ({ value: time, label: timeInWords(time, hourCycle) }));
};
