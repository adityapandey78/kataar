'use client';
import { HOUR_CYCLE } from '@kataar/shared';
import { Choice } from '@/common/components/aria/select';
import { timeInWords, timeOptions } from '@/common/helpers/clock';
import type { TimePickerProps } from '@/common/types/components';

/** When most events start. */
const EVENING = '19:00';

/** A time of day: every quarter of an hour in a list, any other minute by typing it. */
export const TimePicker = ({
  value,
  hourCycle = HOUR_CYCLE.TWELVE_HOURS,
  ...rest
}: TimePickerProps) => {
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
