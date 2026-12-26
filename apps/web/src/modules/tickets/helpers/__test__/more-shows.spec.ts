import { describe, expect, it } from 'vitest';
import type { ListedEvent } from '@/common/types/event';
import { pickMoreShows } from '@/modules/tickets/helpers/more-shows';

const show = (id: string, more: Partial<ListedEvent> = {}) =>
  ({ id, status: 'on_sale', left: 'many', ...more }) as ListedEvent;

describe('more from a store', () => {
  it('offers only what somebody can still buy and does not have yet', () => {
    const shows = [
      show('mine'),
      show('gone', { left: 'none' }),
      show('over', { status: 'closed' }),
      show('a'),
      show('b', { left: 'few' }),
    ];
    expect(pickMoreShows(shows, new Set(['mine'])).map(({ id }) => id)).toEqual(['a', 'b']);
  });

  it('stops at four', () => {
    expect(
      pickMoreShows(
        ['a', 'b', 'c', 'd', 'e'].map((id) => show(id)),
        new Set(),
      ),
    ).toHaveLength(4);
  });
});
