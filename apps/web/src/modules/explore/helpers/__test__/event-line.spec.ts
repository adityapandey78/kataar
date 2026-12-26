import { describe, expect, it } from 'vitest';
import { describeLine } from '@/modules/explore/helpers/event-line';

const event = {
  startsAt: '2027-01-02T14:00:00.000Z',
  venue: { timezone: 'Asia/Kolkata' },
  cheapest: { priceMinor: 34_900, currency: 'INR' },
};

describe('what stands in front of an event without a poster', () => {
  it('is its price, its day or its date', () => {
    expect(describeLine(event, 'price')).toEqual({
      lead: '₹349',
      spokenLead: 'From ₹349',
      detail: 'Sat 2 Jan',
    });
    expect(describeLine(event, 'day')).toEqual({
      lead: 'Sat',
      spokenLead: 'Sat',
      detail: '7:30 pm',
    });
    expect(describeLine(event, 'date')).toEqual({
      lead: '2 Jan',
      spokenLead: '2 Jan',
      detail: 'Sat',
    });
  });

  it('says free where nothing has to be paid', () => {
    const free = { ...event, cheapest: { priceMinor: 0, currency: 'INR' } };
    expect(describeLine(free, 'price')).toMatchObject({ lead: 'Free', spokenLead: 'Free' });
  });
});
