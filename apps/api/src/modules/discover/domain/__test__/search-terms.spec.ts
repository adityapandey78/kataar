import { describe, expect, it } from 'vitest';
import { CITIES } from '@kataar/shared';
import {
  findKinds,
  searchTerms,
  significantWords,
} from '@/modules/discover/domain/search-terms.js';

const texts = (q: string) => searchTerms(q).map(({ text }) => text);
const types = (q: string) => searchTerms(q)[0]!.types;

describe('the words of a search', () => {
  it.each([
    ['raga pune', ['raga', 'pune']],
    ['  Raga,  PUNE! ', ['raga', 'pune']],
    ['comedy shows in Navi Mumbai', ['comedy', 'navi mumbai']],
    ['new delhi new year', ['new delhi', 'new', 'year']],
    ["Valentine's", ['valentine']],
    ['jazz', ['jazz']],
    ['yoga classes', ['yoga', 'class']],
    ['matches in west bengal', ['match', 'west bengal']],
    ['गरबा रात', ['गरबा', 'रात']],
  ])('of "%s"', (q, expected) => {
    expect(texts(q)).toEqual(expected);
  });

  it('keeps a small word when there is no other', () => {
    expect(texts('the show')).toEqual(['the', 'show']);
  });

  it('finds nothing to look for in signs alone', () => {
    expect(texts('?!')).toEqual([]);
  });

  it('looks for so many words and no more', () => {
    expect(texts('a b c d e f g h i j k l').length).toBe(8);
  });

  it('knows a city by any of its names, with its suburbs, and a state with its cities', () => {
    expect(searchTerms('bangalore')[0]!.places).toContain('bengaluru');
    expect(searchTerms('thane')[0]!.places).toEqual(
      expect.arrayContaining(['mumbai', 'navi mumbai', 'thane']),
    );
    expect(searchTerms('kerala')[0]!.places).toEqual(expect.arrayContaining(['kochi', 'munnar']));
    expect(searchTerms('raga')[0]!.places).toEqual([]);
  });

  it('knows every city and every state by its whole name', () => {
    const missed = CITIES.flatMap(({ name, state, places }) =>
      [name, state].filter((whole) => {
        const terms = searchTerms(whole);
        return (
          terms.length !== 1 ||
          !places.every((place) => terms[0]!.places.includes(place.toLowerCase()))
        );
      }),
    );
    expect(missed).toEqual([]);
  });

  it('knows what an event is by the words people use for it', () => {
    expect(types('dandiya')).toEqual(['garba']);
    expect(types('techno')).toEqual(['electronic']);
    expect(types('5k')).toEqual(['runs-and-rides']);
    expect(types('standup')).toContain('stand-up');
    expect(types('treks')).toContain('treks');
    expect(types('rap')).toContain('hip-hop');
    expect(types('rap')).not.toContain('photo-film-and-writing');
  });

  it('takes a name whole, with the words beside it, so that "garba" is no dance class', () => {
    expect(types('garba')).toEqual(['garba']);
    expect(types('garba class pune')).toContain('music-and-dance-classes');
    expect(searchTerms('open mic').map((term) => term.types)).toEqual([
      types('open mic'),
      types('open mic'),
    ]);
    expect(types('open mic').toSorted()).toEqual([
      'comedy-open-mics',
      'jams-and-karaoke',
      'poetry-and-storytelling',
    ]);
    expect(searchTerms('food walk')[1]!.types).toEqual(['walks-and-day-trips']);
  });

  it('goes by how names begin while somebody types, or when nothing has that name alone', () => {
    expect(types('garb')).toContain('garba');
    expect(types('wine').toSorted()).toEqual(['food-festivals', 'tastings']);
    expect(types('kids').toSorted()).toEqual(['childrens-camps', 'childrens-theatre']);
    expect(searchTerms('come')[0]!.categories).toEqual(['comedy']);
  });

  it('takes a word for a category as all its types, with those that also stand there', () => {
    const [comedy] = searchTerms('comedy');
    expect(comedy!.categories).toEqual(['comedy']);
    expect(searchTerms('dance')[0]!.types).toContain('garba');
    expect(searchTerms('concerts')[0]!.categories).toEqual(['music']);
    expect(searchTerms('yoga classes')[1]!.categories).toEqual(['workshop']);
  });
});

describe('what somebody may mean who is still typing', () => {
  const names = (typed: string) =>
    findKinds(significantWords(typed)).map(({ category, type }) => type ?? category);

  it('is the kind of that name first, a category before its types', () => {
    expect(names('comedy')[0]).toBe('comedy');
    expect(names('comedy shows')[0]).toBe('comedy');
    expect(names('garba')[0]).toBe('garba');
    expect(names('stand')[0]).toBe('stand-up');
    expect(names('Stand-up')[0]).toBe('stand-up');
    expect(names('trek')[0]).toBe('treks');
    expect(names('dandiya')).toContain('garba');
  });

  it('is nothing when no word of ours begins like it', () => {
    expect(names('zither')).toEqual([]);
    expect(names('?!')).toEqual([]);
  });
});
