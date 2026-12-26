'use client';
import { HOUR_CYCLE } from '@kataar/shared';
import { SearchableSelect } from '@/common/components/aria/select';
import { timeInWords, timeOptions } from '@/common/helpers/typed-time';
import type { TimePickerProps } from '@/common/types/components';

/** Where the list opens: when most events start. */
const USUAL_START = '19:00';

export const TimePicker = ({
  value,
  hourCycle = HOUR_CYCLE.TWELVE_HOURS,
  ...rest
}: TimePickerProps) => {
  return (
    <SearchableSelect
      {...rest}
      value={value ?? ''}
      valueText={value && timeInWords(value, hourCycle)}
      placeholder="Choose a time"
      searchLabel="Type a time"
      emptyText={`Type it like ${timeInWords('19:40', hourCycle)}.`}
      startAt={USUAL_START}
      findOptions={(typed) => timeOptions(typed, hourCycle)}
    />
  );
};
