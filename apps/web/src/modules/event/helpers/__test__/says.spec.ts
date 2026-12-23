import { describe, expect, it } from 'vitest';
import { ApiError, NoAnswer } from '@/common/services/api';
import { holdSays, joinSays, whyNotHeld } from '@/modules/event/helpers/says';

const EVENT = { name: 'Opening Night', venue: { name: 'Rang Bhavan', city: null, timezone: 'Asia/Kolkata' }, sections: [{ id: 'floor', name: 'Floor' }] };

describe('what is said about holding tickets', () => {
  it('says until when, by the clock of the venue', () => {
    const done = holdSays(EVENT, 2).done as (until: string) => object;
    expect(done('2030-01-15T14:12:00.000Z')).toMatchObject({ words: '2 tickets held for you until 7:42 pm', spoken: '2 tickets for Opening Night are held for you until 7:42 pm.' });
  });

  it('pities whoever was too late, and nobody else', () => {
    const mark = (code: string) => (holdSays(EVENT, 1).failed as (error: unknown) => { mark?: string })(new ApiError(409, code, '')).mark;
    expect(mark('hold.seats_unavailable')).toBe('pity');
    expect(mark('hold.sold_out')).toBe('pity');
    expect(mark('hold.too_many_tickets')).toBeUndefined();
  });

  it('names the section that is too full, and says that nothing is held', () => {
    expect(whyNotHeld(new ApiError(409, 'hold.sold_out', 'x', { sectionId: 'floor' }), EVENT)).toMatchObject({ title: 'Nothing is held yet', text: expect.stringContaining('places left in Floor') });
    expect(whyNotHeld(new ApiError(422, 'hold.too_many_tickets', 'You can take up to 4 tickets at a time.'), EVENT)).toEqual({ text: 'You can take up to 4 tickets at a time. Nothing is held yet.' });
  });

  it('does not say that nothing is held when no answer came', () => {
    expect(whyNotHeld(new NoAnswer(true), EVENT)).toMatchObject({ title: 'We could not tell' });
  });
});

it('tells who joined before the opening from who joined after it', () => {
  const { done } = joinSays;
  expect([true, false].map((open) => (done as (open: boolean) => { words: string })(open).words)).toEqual(['You are in line', 'You are in the draw']);
});
