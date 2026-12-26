import { afterEach, describe, expect, it, vi } from 'vitest';
import { announceDone } from '@/common/helpers/announce-result';
import { getToasts, forgetToasts } from '@/common/helpers/toast';
import { ApiError, NetworkError } from '@/common/services/api';
import type { ToastContent, Toast } from '@/common/types/helpers';
import { samePriceSet, sectionRemoved } from '@/modules/shows/helpers/form-undo-messages';
import { draftDeleted, eventPutOnSale } from '@/modules/shows/helpers/show-messages';
import { mapRemoved } from '@/modules/shows/helpers/venue-messages';
import type { Setup } from '@/modules/shows/types/services';

const press = ({ action }: ToastContent | Toast) =>
  (action!.target as (slip: Toast) => void)(getToasts()[0]!);
const shownToasts = () => getToasts().map(({ tone, text }) => ({ tone, text: text }));

afterEach(forgetToasts);

describe('undoing what only a form knows', () => {
  it('puts it back at once, and says so', () => {
    const putBack = vi.fn<() => void>();
    press(sectionRemoved('Lower Stand', 2, putBack));
    expect(putBack).toHaveBeenCalledOnce();
    expect(getToasts()).toMatchObject([
      { tone: 'done', text: 'It is back', screenReaderText: 'Lower Stand is back' },
    ]);
  });

  it('calls a section without a name by its number', () => {
    expect(sectionRemoved(' ', 3, vi.fn<() => void>()).text).toBe('Removed: section 3');
    press(sectionRemoved(' ', 3, vi.fn<() => void>()));
    expect(getToasts()[0]!.screenReaderText).toBe('Section 3 is back');
  });

  it('names one price for all only when it is a price', () => {
    expect(samePriceSet('2500', 6, vi.fn<() => void>()).text).toBe('₹2,500 for all 6 sections');
    expect(samePriceSet('0', 6, vi.fn<() => void>()).text).toBe('₹0 for all 6 sections');
    expect(samePriceSet('25oo', 6, vi.fn<() => void>()).text).toBe('Same price for all 6 sections');
  });
});

const takeAwayAndUndo = (putBack: () => Promise<unknown>): void => {
  announceDone({}, mapRemoved({ id: 'v1', name: 'Phoenix Arena' }, putBack), undefined);
  press(getToasts()[0]!);
};

describe('a map that was taken away', () => {
  it('is put back, and says how that goes', async () => {
    takeAwayAndUndo(() => Promise.resolve());
    expect(shownToasts()).toEqual([{ tone: 'busy', text: 'Putting it back' }]);
    await vi.waitFor(() =>
      expect(shownToasts()).toEqual([
        { tone: 'done', text: 'The map is back. Buyers see it within five minutes.' },
      ]),
    );
  });

  it.each([
    [
      'refused',
      new ApiError(403, 'auth.forbidden', 'Your role cannot do this.'),
      'Not undone. Your role cannot do this.',
    ],
    ['not answered', new NetworkError(true), 'We could not tell whether it was undone.'],
  ])('says what is true when that is %s, and leads to the map', async (_, error, text) => {
    takeAwayAndUndo(() => Promise.reject(error));
    await vi.waitFor(() =>
      expect(getToasts()).toMatchObject([
        { tone: 'failed', text, action: { target: '/dashboard/shows/venues/v1' } },
      ]),
    );
  });
});

it('says of an event on sale whether buyers can buy yet', () => {
  expect(eventPutOnSale('Midnight Qawwali', null).success).toMatchObject({
    text: 'On sale: Midnight Qawwali',
  });
  expect(eventPutOnSale('Midnight Qawwali', 'Fri 2 Jan, 12 noon').success).toMatchObject({
    text: 'Buyers can see it: Midnight Qawwali',
    screenReaderText:
      'Buyers can see Midnight Qawwali. Sales open by themselves on Fri 2 Jan, 12 noon.',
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
    press(getToasts()[0]!);
    await vi.waitFor(() =>
      expect(getToasts()).toMatchObject([
        { tone: 'done', text: 'It is back: Monsoon', action: { target: '/dashboard/shows/new' } },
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
    expect(getToasts()).toMatchObject([{ text: 'Deleted: Monsoon' }]);
    expect(getToasts()[0]!.action).toBeUndefined();
  });
});
