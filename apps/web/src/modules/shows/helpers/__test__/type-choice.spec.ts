import { describe, expect, it } from 'vitest';
import { EVENT_TYPES } from '@kataar/shared';
import {
  listExploreCategories,
  SOMETHING_ELSE,
  listCurrentExploreCategories,
  findTypeOptions,
} from '@/modules/shows/helpers/type-choice';

const found = (typed: string) => findTypeOptions(typed).map(({ value }) => value);

describe('"What is it?"', () => {
  it('offers everything, and "Something else" at the end', () => {
    expect(found(' ')).toEqual([...EVENT_TYPES, SOMETHING_ELSE]);
  });

  it.each([
    ['dandiya', 'garba'],
    ['Holi', 'holi'],
    ['standup', 'stand-up'],
    ['stand up', 'stand-up'],
    ['open-mic', 'jams-and-karaoke'],
    ['ras  garba', 'garba'],
    ['trek', 'treks'],
    ['5K', 'runs-and-rides'],
  ])('finds %s', (typed, type) => {
    expect(found(typed)[0]).toBe(type);
  });

  it('offers every home of a word that has several', () => {
    expect(found('open mic').slice(0, 3).toSorted()).toEqual([
      'comedy-open-mics',
      'jams-and-karaoke',
      'poetry-and-storytelling',
    ]);
    expect(found('jatra')).toEqual(['folk-theatre', 'fairs-and-markets', SOMETHING_ELSE]);
  });

  it('finds words by how they begin, and not by letters in the middle', () => {
    expect(found('rap')).toContain('hip-hop');
    expect(found('rap')).not.toContain('photo-film-and-writing');
  });

  it('finds the types of a category by its name, after those that have the word themselves', () => {
    expect(found('workshops')).toContain('cooking');
    expect(found('comedy')[0]).toBe('comedy-open-mics');
    expect(found('comedy')).toContain('stand-up');
  });

  it('names both places of a type that has two', () => {
    expect(listExploreCategories({ type: 'garba', category: 'festival' })).toEqual([
      'Festivals',
      'Dance',
    ]);
    expect(listExploreCategories({ type: 'treks', category: 'outdoors' })).toEqual(['Outdoors']);
    expect(listExploreCategories({ type: null, category: 'music' })).toEqual(['Music']);
  });

  it('leaves out Outdoors while an outing does not say what that page asks of it', () => {
    const said = { level: 'easy', weather: 'may_move' } as const;
    const [trek, run] = [
      { type: 'treks', category: 'outdoors' },
      { type: 'runs-and-rides', category: 'sports' },
    ] as const;
    expect([
      listCurrentExploreCategories({ ...trek, ...said }),
      listCurrentExploreCategories({ ...run, ...said }),
    ]).toEqual([['Outdoors'], ['Sports', 'Outdoors']]);
    expect([
      listCurrentExploreCategories({ ...trek, ...said, weather: null }),
      listCurrentExploreCategories({ ...run, ...said, level: null }),
    ]).toEqual([[], ['Sports']]);
    expect(
      listCurrentExploreCategories({
        type: 'garba',
        category: 'festival',
        level: null,
        weather: null,
      }),
    ).toEqual(['Festivals', 'Dance']);
  });

  it('says where each will stand, and leaves a way when nothing fits', () => {
    expect(findTypeOptions('dandiya')[0]).toEqual({
      value: 'garba',
      label: 'Garba and dandiya',
      note: 'In Festivals and Dance. The night itself.',
    });
    expect(findTypeOptions('zzz')).toEqual([
      {
        value: SOMETHING_ELSE,
        label: 'Something else',
        note: 'Nothing fits "zzz". Try another word, or tell us what it is.',
      },
    ]);
  });
});
