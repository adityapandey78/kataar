import { describe, expect, it } from 'vitest';
import { explainEmptyResult } from '@/modules/explore/helpers/empty-result';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import type { Filters } from '@/modules/explore/types/explore';

const WEDNESDAY = Date.parse('2026-12-23T12:00:00+05:30');
const why = (filters: Partial<Filters>, city: string | null = null, elsewhere = 0) =>
  explainEmptyResult(
    { ...NO_FILTERS, ...filters },
    city,
    { cities: elsewhere ? [{ name: 'Goa', events: elsewhere }] : [] },
    WEDNESDAY,
  );

describe('an empty list says why', () => {
  it.each<[string, ReturnType<typeof why>, string, string[]]>([
    ['nothing is on sale', why({}), 'Nothing on sale right now', []],
    [
      'nobody knows the city',
      why({ city: 'Atlantis' }),
      'We do not know this city yet',
      ['See every city'],
    ],
    [
      'the city is empty',
      why({ city: 'Pune' }, 'Pune'),
      'Nothing on in Pune right now',
      ['See every city'],
    ],
    ['the word is nowhere', why({ q: 'zither' }), 'Nothing for "zither"', ['See everything']],
    [
      'the word is elsewhere',
      why({ q: 'raga', city: 'Pune' }, 'Pune', 3),
      'Nothing for "raga" in Pune',
      ['Look in every city'],
    ],
    [
      'the word is nowhere with these filters',
      why({ q: 'raga', price: 'free' }),
      'Nothing for "raga" with these filters',
      ['See everything'],
    ],
    [
      'the category is empty here',
      why({ category: 'food', city: 'Pune' }, 'Pune', 2),
      'Nothing under Food in Pune right now',
      ['See everything in Pune', 'Food in every city'],
    ],
    [
      'the kind is not on',
      why({ type: 'treks', city: 'Pune' }, 'Pune', 2),
      'Nothing under Treks and hikes near Pune right now',
      ['See all Outdoors', 'Treks and hikes in every city'],
    ],
    [
      'the day is quiet',
      why({ when: 'today', city: 'Pune' }, 'Pune'),
      'A quiet Wednesday in Pune',
      ['See any day'],
    ],
    ['the weekend is empty', why({ when: 'weekend' }), 'Nothing this weekend', ['See any day']],
    [
      'nobody goes out this weekend',
      why({ category: 'outdoors', when: 'weekend', city: 'Pune' }, 'Pune'),
      'Nothing this weekend near Pune',
      ['See the next ones'],
    ],
    [
      'no outing is this easy',
      why({ category: 'outdoors', level: 'everyone' }),
      'Nothing with these filters',
      ['See everything'],
    ],
    [
      'there is no festival that month',
      why(
        { category: 'festival', when: { from: '2027-02-01', to: '2027-02-28' }, city: 'Pune' },
        'Pune',
      ),
      'No festival here yet',
      ['See all festivals'],
    ],
    [
      'nothing is made for children',
      why({ forChildren: true, city: 'Pune' }, 'Pune'),
      'Nothing with these filters',
      ['See everything in Pune'],
    ],
    [
      'nothing costs so little',
      why({ price: 'free', category: 'music' }),
      'Nothing with these filters',
      ['See everything'],
    ],
  ])('when %s', (_, { title, nextSteps }, expected, labels) => {
    expect(title).toBe(expected);
    expect(nextSteps.map(({ label }) => label)).toEqual(labels);
  });

  it('counts what is on elsewhere, and leads there with the same word', () => {
    const { text, nextSteps } = why({ q: 'raga', city: 'Pune' }, 'Pune', 3);
    expect(text).toBe('But 3 events in other cities.');
    expect(nextSteps[0]!.filters).toEqual({ ...NO_FILTERS, q: 'raga' });
  });

  it('lets one filter be taken off only where there are several things in the way', () => {
    expect(why({ category: 'food' }).canRemoveFilters).toBeUndefined();
    expect(why({ category: 'food', when: 'today' }).canRemoveFilters).toBe(true);
  });
});
