import { eventDate, formatDayTime } from '@/common/helpers/format';
import type { Show } from '@/common/services/sales';
import { SALES_END } from '@/modules/shows/constants/form';
import { salesEndKind } from '@/modules/shows/helpers/form-times';

type Times = Pick<Show, 'startsAt' | 'endsAt' | 'salesEndAt'>;

/** Every time of an event beside its start, for whoever organizes it. */
export const timesWords = (show: Times & Pick<Show, 'venue'>, doorsAt: string | null): string => {
  const { timezone } = show.venue;
  const doors = doorsAt ? `Doors open ${eventDate(doorsAt, timezone).time}. ` : '';
  const end = show.endsAt ? `It ends ${formatDayTime(show.endsAt, timezone)}. ` : '';
  return `${doors}${end}Online sales end ${salesEndWords(show, timezone)}.`;
};

/** After "Online sales end". */
export const salesEndWords = (times: Times, timezone: string): string => {
  switch (salesEndKind(times)) {
    case SALES_END.AT_START:
      return 'when it starts';
    case SALES_END.AT_END:
      return 'when it ends';
    case SALES_END.AT_SET_TIME:
      return formatDayTime(times.salesEndAt!, timezone);
  }
};
