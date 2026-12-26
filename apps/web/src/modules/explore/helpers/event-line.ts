import { eventDate, formatDay, formatFrom, formatPrice } from '@/common/helpers/format';
import { EVENT_LINE, type EventLine } from '@/modules/explore/constants/page';
import type { FoundEvent, LineText } from '@/modules/explore/types/helpers';

export const describeLine = (
  {
    startsAt,
    venue,
    cheapest,
  }: Pick<FoundEvent, 'startsAt' | 'cheapest'> & {
    venue: Pick<FoundEvent['venue'], 'timezone'>;
  },
  line: EventLine,
): LineText => {
  const { weekday, day, month, time } = eventDate(startsAt, venue.timezone);
  switch (line) {
    case EVENT_LINE.PRICE:
      return {
        lead: formatPrice(cheapest.priceMinor, cheapest.currency),
        spokenLead: formatFrom(cheapest),
        detail: formatDay(startsAt, venue.timezone),
      };
    case EVENT_LINE.DAY:
      return { lead: weekday, spokenLead: weekday, detail: time };
    case EVENT_LINE.DATE: {
      const date = `${day} ${month}`;
      return { lead: date, spokenLead: date, detail: weekday };
    }
  }
};
