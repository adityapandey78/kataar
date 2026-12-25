import { describe, expect, it } from 'vitest';
import type { Message } from '@/common/helpers/toast';
import { ApiError, NoAnswer } from '@/common/services/api';
import { holdSays, joinSays, whyNotHeld, whyNotJoined } from '@/modules/event/helpers/says';

const EVENT = {
  name: 'Opening Night',
  venue: {
    name: 'Rang Bhavan',
    city: null,
    timezone: 'Asia/Kolkata',
    address: null,
    coordinates: null,
    gates: [],
  },
  sections: [{ id: 'floor', name: 'Floor' }],
};

const MOST = new ApiError(
  409,
  'hold.person_limit',
  'You have 4 tickets for this event, the most for one person.',
  { max: 4, left: 0 },
);
const ONE_MORE = new ApiError(
  409,
  'hold.person_limit',
  'You can take 1 more ticket for this event.',
  { max: 4, left: 1 },
);

describe('what is said about holding tickets', () => {
  it('says until when, by the clock of the venue', () => {
    const done = holdSays(EVENT, 2).done as (until: string) => object;
    expect(done('2030-01-15T14:12:00.000Z')).toMatchObject({
      words: '2 tickets held for you until 7:42 pm',
      spoken: '2 tickets for Opening Night are held for you until 7:42 pm.',
    });
  });

  it('pities whoever was too late, and nobody else', () => {
    const mark = (code: string) =>
      (holdSays(EVENT, 1).failed as (error: unknown) => { mark?: string })(
        new ApiError(409, code, ''),
      ).mark;
    expect(mark('hold.seats_unavailable')).toBe('pity');
    expect(mark('hold.sold_out')).toBe('pity');
    expect(mark('hold.too_many_tickets')).toBeUndefined();
  });

  it('names the section that is too full, and says that nothing is held', () => {
    expect(
      whyNotHeld(new ApiError(409, 'hold.sold_out', 'x', { sectionId: 'floor' }), EVENT),
    ).toMatchObject({
      title: 'Nothing is held yet',
      text: expect.stringContaining('places left in Floor'),
    });
    expect(
      whyNotHeld(
        new ApiError(422, 'hold.too_many_tickets', 'You can take up to 4 tickets at a time.'),
        EVENT,
      ),
    ).toEqual({ text: 'You can take up to 4 tickets at a time. Nothing is held yet.' });
  });

  it('does not say that nothing is held when no answer came', () => {
    expect(whyNotHeld(new NoAnswer(true), EVENT)).toMatchObject({ title: 'We could not tell' });
  });
});

it('tells who joined before the opening from who joined after it', () => {
  const { done } = joinSays;
  expect(
    [true, false].map((open) => (done as (open: boolean) => { words: string })(open).words),
  ).toEqual(['You are in line', 'You are in the draw']);
});

describe('what is said about the limit for one person', () => {
  it('leads whoever has the most to their tickets, and offers no other try', () => {
    expect(whyNotHeld(MOST, EVENT)).toEqual({
      text: 'You have 4 tickets for this event, the most for one person. What you picked was not held.',
      hasMost: true,
    });
    expect(whyNotJoined(MOST)).toEqual({
      text: 'You have 4 tickets for this event, the most for one person.',
      hasMost: true,
    });
    for (const { failed } of [holdSays(EVENT, 1), joinSays]) {
      const { words, way } = (failed as (refusal: ApiError) => Message)(MOST);
      expect(words).not.toContain('yet');
      expect(way).toMatchObject({ go: '/tickets' });
    }
  });

  it('tells whoever can still take some to pick fewer', () => {
    expect(whyNotHeld(ONE_MORE, EVENT)).toEqual({
      title: 'Nothing is held yet',
      text: 'You can take 1 more ticket for this event. Your places are still picked. Remove some, then press Hold tickets again.',
    });
  });
});
