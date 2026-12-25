import { afterEach, describe, expect, it, vi } from 'vitest';
import { announceDone } from '@/common/helpers/operation';
import { allToasts, forgetToasts } from '@/common/helpers/toast';
import { ApiError, NoAnswer } from '@/common/services/api';
import type { Message, Toast } from '@/common/types/helpers';
import {
  draftDeleted,
  mapTakenAway,
  onSale,
  samePrice,
  sectionRemoved,
} from '@/modules/shows/helpers/says';
import type { Setup } from '@/modules/shows/types/services';

const press = ({ way }: Message | Toast) => (way!.go as (slip: Toast) => void)(allToasts()[0]!);
const said = () => allToasts().map(({ tone, words }) => ({ tone, words }));

afterEach(forgetToasts);

describe('undoing what only a form knows', () => {
  it('puts it back at once, and says so', () => {
    const putBack = vi.fn<() => void>();
    press(sectionRemoved('Lower Stand', 2, putBack));
    expect(putBack).toHaveBeenCalledOnce();
    expect(allToasts()).toMatchObject([
      { tone: 'done', words: 'It is back', spoken: 'Lower Stand is back' },
    ]);
  });

  it('calls a section without a name by its number', () => {
    expect(sectionRemoved(' ', 3, vi.fn<() => void>()).words).toBe('Removed: section 3');
    press(sectionRemoved(' ', 3, vi.fn<() => void>()));
    expect(allToasts()[0]!.spoken).toBe('Section 3 is back');
  });

  it('names one price for all only when it is a price', () => {
    expect(samePrice('2500', 6, vi.fn<() => void>()).words).toBe('₹2,500 for all 6 sections');
    expect(samePrice('0', 6, vi.fn<() => void>()).words).toBe('₹0 for all 6 sections');
    expect(samePrice('25oo', 6, vi.fn<() => void>()).words).toBe('Same price for all 6 sections');
  });
});

const takeAwayAndUndo = (putBack: () => Promise<unknown>): void => {
  announceDone({}, mapTakenAway({ id: 'v1', name: 'Phoenix Arena' }, putBack), undefined);
  press(allToasts()[0]!);
};

describe('a map that was taken away', () => {
  it('is put back, and says how that goes', async () => {
    takeAwayAndUndo(() => Promise.resolve());
    expect(said()).toEqual([{ tone: 'busy', words: 'Putting it back' }]);
    await vi.waitFor(() =>
      expect(said()).toEqual([
        { tone: 'done', words: 'The map is back. Buyers see it within five minutes.' },
      ]),
    );
  });

  it.each([
    [
      'refused',
      new ApiError(403, 'auth.forbidden', 'Your role cannot do this.'),
      'Not undone. Your role cannot do this.',
    ],
    ['not answered', new NoAnswer(true), 'We could not tell whether it was undone.'],
  ])('says what is true when that is %s, and leads to the map', async (_, error, words) => {
    takeAwayAndUndo(() => Promise.reject(error));
    await vi.waitFor(() =>
      expect(allToasts()).toMatchObject([
        { tone: 'failed', words, way: { go: '/dashboard/shows/venues/v1' } },
      ]),
    );
  });
});

it('says of an event on sale whether buyers can buy yet', () => {
  expect(onSale('Midnight Qawwali', null).done).toMatchObject({
    words: 'On sale: Midnight Qawwali',
  });
  expect(onSale('Midnight Qawwali', 'Fri 2 Jan, 12 noon').done).toMatchObject({
    words: 'Buyers can see it: Midnight Qawwali',
    spoken: 'Buyers can see Midnight Qawwali. Sales open by themselves on Fri 2 Jan, 12 noon.',
  });
});

describe('a draft that was deleted', () => {
  const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
  const draft = {
    id: 'e',
    seriesId: null,
    startsAt: inHours(24),
    salesEndAt: inHours(20),
    ticketTypes: [{ batches: [{ endsAt: inHours(2) }, { endsAt: null }] }] as Setup['ticketTypes'],
  } as Setup;
  const say = (
    before: Setup | null,
    putBack = vi.fn<(before: Setup) => Promise<{ id: string }>>(() =>
      Promise.resolve({ id: 'new' }),
    ),
  ) => {
    announceDone({}, draftDeleted('Monsoon', putBack), before);
    return putBack;
  };

  it('can be made again as it was, and leads there', async () => {
    const putBack = say(draft);
    press(allToasts()[0]!);
    await vi.waitFor(() =>
      expect(allToasts()).toMatchObject([
        { tone: 'done', words: 'It is back: Monsoon', way: { go: '/dashboard/shows/new' } },
      ]),
    );
    expect(putBack).toHaveBeenCalledExactlyOnceWith(draft);
  });

  it.each([
    ['one date of a series', { ...draft, seriesId: 's' }],
    ['one whose time has passed', { ...draft, startsAt: inHours(-1), salesEndAt: null }],
    [
      'one that is still to come, but was sold only until an hour ago',
      { ...draft, salesEndAt: inHours(-1) },
    ],
    [
      'one whose early bird is over',
      {
        ...draft,
        ticketTypes: [
          { batches: [{ endsAt: inHours(-1) }, { endsAt: null }] },
        ] as Setup['ticketTypes'],
      },
    ],
    ['one that was gone already', null],
  ])('offers nothing it cannot do: %s', (_, before) => {
    say(before);
    expect(allToasts()).toMatchObject([{ words: 'Deleted: Monsoon' }]);
    expect(allToasts()[0]!.way).toBeUndefined();
  });
});
