import { expect, it } from 'vitest';
import { timesText } from '@/modules/shows/helpers/times-text';

const show = {
  startsAt: '2027-01-02T14:00:00.000Z',
  endsAt: null,
  salesEndAt: null,
  venue: { name: 'Hall', timezone: 'Asia/Kolkata' },
};
const endsAt = '2027-01-03T16:30:00.000Z';

it('says when doors open, when it ends and until when it sells', () => {
  expect(timesText(show, null)).toBe('Online sales end when it starts.');
  expect(timesText({ ...show, endsAt, salesEndAt: endsAt }, '2027-01-02T13:00:00.000Z')).toBe(
    'Doors open 6:30 pm. It ends Sun 3 Jan, 10:00 pm. Online sales end when it ends.',
  );
  expect(timesText({ ...show, salesEndAt: '2027-01-01T12:30:00.000Z' }, null)).toBe(
    'Online sales end Fri 1 Jan, 6:00 pm.',
  );
});
