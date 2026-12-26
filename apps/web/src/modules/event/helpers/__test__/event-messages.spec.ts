import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from '@/common/services/api';
import type { ToastContent } from '@/common/types/helpers';
import {
  holdMessages,
  joinMessages,
  explainHoldFailure,
  explainJoinFailure,
} from '@/modules/event/helpers/event-messages';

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
    const done = holdMessages(EVENT, 2).success as (until: string) => object;
    expect(done('2030-01-15T14:12:00.000Z')).toMatchObject({
      text: '2 tickets held for you until 7:42 pm',
      screenReaderText: '2 tickets for Opening Night are held for you until 7:42 pm.',
    });
  });

  it('pities whoever was too late, and nobody else', () => {
    const iconFor = (code: string) =>
      (holdMessages(EVENT, 1).failure as (error: unknown) => { icon?: string })(
        new ApiError(409, code, ''),
      ).icon;
    expect(iconFor('hold.seats_unavailable')).toBe('pity');
    expect(iconFor('hold.sold_out')).toBe('pity');
    expect(iconFor('hold.too_many_tickets')).toBeUndefined();
  });

  it('says that nothing is held when somebody else was faster', () => {
    expect(
      explainHoldFailure(new ApiError(409, 'hold.seats_unavailable', 'x'), EVENT),
    ).toMatchObject({
      title: 'Nothing is held yet',
      text: expect.stringContaining('Someone took a seat you picked'),
    });
  });

  it('names the section that is too full, and says that nothing is held', () => {
    expect(
      explainHoldFailure(new ApiError(409, 'hold.sold_out', 'x', { sectionId: 'floor' }), EVENT),
    ).toMatchObject({
      title: 'Nothing is held yet',
      text: expect.stringContaining('places left in Floor'),
    });
    expect(
      explainHoldFailure(
        new ApiError(422, 'hold.too_many_tickets', 'You can take up to 4 tickets at a time.'),
        EVENT,
      ),
    ).toEqual({ text: 'You can take up to 4 tickets at a time. Nothing is held yet.' });
  });

  it('does not say that nothing is held when no answer came', () => {
    expect(explainHoldFailure(new NetworkError(true), EVENT)).toMatchObject({
      title: 'We could not tell',
    });
  });
});

it('tells who joined before the opening from who joined after it', () => {
  const { success } = joinMessages;
  expect(
    [true, false].map((open) => (success as (open: boolean) => { text: string })(open).text),
  ).toEqual(['You are in the queue', 'You are in the draw']);
});

describe('what is said about the limit for one person', () => {
  it('leads whoever has the most to their tickets, and offers no other try', () => {
    expect(explainHoldFailure(MOST, EVENT)).toEqual({
      text: 'You have 4 tickets for this event, the most for one person. What you picked was not held.',
      hasReachedPersonLimit: true,
    });
    expect(explainJoinFailure(MOST)).toEqual({
      text: 'You have 4 tickets for this event, the most for one person.',
      hasReachedPersonLimit: true,
    });
    for (const { failure } of [holdMessages(EVENT, 1), joinMessages]) {
      const { text, action } = (failure as (refusal: ApiError) => ToastContent)(MOST);
      expect(text).not.toContain('yet');
      expect(action).toMatchObject({ target: '/tickets' });
    }
  });

  it('tells whoever can still take some to pick fewer', () => {
    expect(explainHoldFailure(ONE_MORE, EVENT)).toEqual({
      title: 'Nothing is held yet',
      text: 'You can take 1 more ticket for this event. Your places are still picked. Remove some, then press Hold tickets again.',
    });
  });
});
