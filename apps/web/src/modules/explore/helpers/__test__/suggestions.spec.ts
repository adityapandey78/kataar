import { describe, expect, it } from 'vitest';
import type { Json, Suggestions } from '@kataar/shared';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import { suggestionGroups } from '@/modules/explore/helpers/suggestions';

const NOTHING: Json<Suggestions> = {
  city: null,
  kinds: [],
  cities: [],
  events: [],
  performers: [],
  stores: [],
};
const filters = { ...NO_FILTERS, city: 'Mumbai', price: 'free' as const, sort: 'price' as const };
const groups = (typed: string, found: Partial<Json<Suggestions>>, city: string | null = 'Mumbai') =>
  suggestionGroups(typed, { query: typed, suggestions: { ...NOTHING, ...found } }, filters, city);

describe('what stands under the search box', () => {
  it('leads to a page each, in this order, and to the search last', () => {
    const found = groups('garba pune', {
      city: 'Pune',
      kinds: [{ category: 'festival', type: 'garba', events: 1 }],
      cities: [{ name: 'Pune', events: 25 }],
      events: [
        {
          id: 'e1',
          name: 'Garba Night',
          poster: null,
          startsAt: '2027-01-10T14:00:00.000Z',
          venue: { city: 'Pune', timezone: 'Asia/Kolkata' },
          store: { slug: 'thali' },
        },
      ],
      performers: [{ name: 'Garba Queen & Co', events: 3 }],
      stores: [{ name: 'Garba Group', slug: 'garba-group', events: 2 }],
    });
    expect(
      found.map(({ title, options }) => [
        title,
        ...options.map(({ href, label, note }) => [href, label, note]),
      ]),
    ).toEqual([
      ['Kinds of events', ['/explore/pune/garba', 'Garba and dandiya in Pune', '1 event']],
      ['Cities', ['/explore/pune', 'Pune', '25 events']],
      ['Events', ['/thali/events/e1', 'Garba Night', expect.stringMatching(/10 Jan.*, Pune$/)]],
      // Nobody on stage has a page yet: it looks for the name, wherever they play
      ['Artists', ['/explore?q=Garba+Queen+%26+Co', 'Garba Queen & Co', '3 events']],
      ['Organizers', ['/garba-group', 'Garba Group', '2 events']],
      // The words are looked for in the list as it is
      [
        'Search',
        ['/explore/mumbai/free?q=garba+pune&sort=price', 'Search for "garba pune"', undefined],
      ],
    ]);
  });

  it('says that it knows a kind of which nothing is on, in the chosen city', () => {
    const [kinds] = groups('trek', {
      kinds: [
        { category: 'outdoors', type: 'treks', events: 0 },
        { category: 'nightlife', type: null, events: 2 },
      ],
    });
    expect(kinds!.options.map(({ href, label, note }) => [href, label, note])).toEqual([
      ['/explore/mumbai?type=treks', 'Treks and hikes in Mumbai', 'Nothing on right now'],
      ['/explore/mumbai/nightlife', 'Parties and nightlife in Mumbai', '2 events'],
    ]);
  });

  it('says what to try before anything is typed, and offers no search for nothing', () => {
    expect(
      groups('', { kinds: [{ category: 'outdoors', type: 'treks', events: 9 }] }, null),
    ).toMatchObject([{ title: 'Try', options: [{ label: 'Treks and hikes' }] }]);
    expect(groups('', {})).toEqual([]);
    // The first answer is still on its way
    expect(
      suggestionGroups('trek', { query: '', suggestions: NOTHING }, filters, null),
    ).toMatchObject([{ options: [{ label: 'Search for "trek"' }] }]);
  });
});
