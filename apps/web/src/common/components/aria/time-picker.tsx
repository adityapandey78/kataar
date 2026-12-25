'use client';
import { HOUR_CYCLE, type HourCycle } from '@kataar/shared';
import type { DropLabels } from '@/common/components/aria/drop';
import { Choice } from '@/common/components/aria/select';
import { timeInWords, timeOptions } from '@/common/helpers/clock';

/** When most events start. */
const EVENING = '19:00';

interface Props extends DropLabels {
  /** 'HH:MM', on a 24 hour clock. */
  value: string | null;
  onChange(time: string): void;
  hourCycle?: HourCycle;
}

/** A time of day: every quarter of an hour in a list, any other minute by typing it. */
export const TimePicker = ({ value, hourCycle = HOUR_CYCLE.TWELVE_HOURS, ...rest }: Props) => {
  return (
    <Choice
      {...rest}
      value={value ?? ''}
      shown={value && timeInWords(value, hourCycle)}
      placeholder="Choose a time"
      search="Type a time"
      nothing={`Type it like ${timeInWords('19:40', hourCycle)}.`}
      startAt={EVENING}
      find={(typed) => timeOptions(typed, hourCycle)}
    />
  );
};
