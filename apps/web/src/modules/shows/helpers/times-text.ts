import { eventDate, formatDayTime } from '@/common/helpers/format';
import type { Show } from '@/common/types/services';
import { SALES_END } from '@/modules/shows/constants/form';
import { findSalesEndChoice } from '@/modules/shows/helpers/form-times';
import type { EventTimes } from '@/modules/shows/types/helpers';

export const timesText = (
  show: EventTimes & Pick<Show, 'venue'>,
  doorsAt: string | null,
): string => {
  const { timezone } = show.venue;
  const doors = doorsAt ? `Doors open ${eventDate(doorsAt, timezone).time}. ` : '';
  const end = show.endsAt ? `It ends ${formatDayTime(show.endsAt, timezone)}. ` : '';
  return `${doors}${end}Online sales end ${salesEndText(show, timezone)}.`;
};

/** After "Online sales end". */
export const salesEndText = (times: EventTimes, timezone: string): string => {
  switch (findSalesEndChoice(times)) {
    case SALES_END.AT_START:
      return 'when it starts';
    case SALES_END.AT_END:
      return 'when it ends';
    case SALES_END.AT_SET_TIME:
      return formatDayTime(times.salesEndAt!, timezone);
  }
};
