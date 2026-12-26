import { describe, expect, it } from 'vitest';
import {
  EMPTY_VISIT,
  NO_VISIT_ANSWERS,
  toVisitBody,
  validateVisit,
  toVisitForm,
} from '@/modules/shows/helpers/visit-form';
import type { VisitForm } from '@/modules/shows/types/helpers';

const TREK = { type: 'treks', category: 'outdoors' } as const;
const CLASS = { type: 'cooking', category: 'workshop' } as const;
const SHOW = { type: 'art-and-photography', category: 'exhibition' } as const;
const PLAY = { type: 'plays', category: 'theatre' } as const;
const typed: VisitForm = {
  level: 'easy',
  included: ' bus, breakfast ,, guide,bus',
  notIncluded: 'lunch',
  bring: 'water\nshoes with grip',
  weather: 'may_move',
  openingHours: ' Every day ',
  setting: 'both',
  forChildren: true,
};

describe('the questions for outings, classes and exhibitions', () => {
  it('sends things as a list, each once, and what is typed without spaces around it', () => {
    expect(toVisitBody(typed, TREK)).toEqual({
      level: 'easy',
      included: ['bus', 'breakfast', 'guide'],
      notIncluded: ['lunch'],
      bring: ['water', 'shoes with grip'],
      weather: 'may_move',
      setting: 'both',
      forChildren: true,
    });
  });

  it('says nothing about what this type is not asked, because the API keeps that for when the type is put right', () => {
    expect(toVisitBody(typed, CLASS)).toEqual({
      included: ['bus', 'breakfast', 'guide'],
      notIncluded: ['lunch'],
      bring: ['water', 'shoes with grip'],
      setting: 'both',
      forChildren: true,
    });
    expect(toVisitBody(typed, SHOW)).toEqual({
      openingHours: 'Every day',
      setting: 'both',
      forChildren: true,
    });
    expect(toVisitBody(typed, PLAY)).toEqual({ setting: 'both', forChildren: true });
  });

  it('takes back what it is asked and nobody answers, and a level for another one that is chosen', () => {
    expect(toVisitBody(EMPTY_VISIT, TREK)).toEqual({
      level: null,
      included: [],
      notIncluded: [],
      bring: [],
      weather: null,
      setting: null,
      forChildren: null,
    });
    expect(toVisitBody({ ...EMPTY_VISIT, level: 'beginners' }, CLASS)).toMatchObject({
      level: 'beginners',
    });
    expect(toVisitBody(EMPTY_VISIT, CLASS)).toMatchObject({ level: null });
  });

  it('is filled again with what was saved', () => {
    const saved = toVisitBody(typed, TREK);
    expect(toVisitBody(toVisitForm({ ...NO_VISIT_ANSWERS, ...saved }), TREK)).toEqual(saved);
  });

  it('needs opening hours only for what people drop in to, and never an answer about an outing', () => {
    expect(validateVisit(EMPTY_VISIT, SHOW)).toEqual({
      openingHours: 'Tell people when it is open.',
    });
    for (const kind of [TREK, CLASS, PLAY]) {
      expect(validateVisit(EMPTY_VISIT, kind)).toEqual({});
    }
  });

  it('says when something is too long or too much, where it is asked', () => {
    const long = {
      ...EMPTY_VISIT,
      included: 'x'.repeat(81),
      bring: Array.from({ length: 21 }, (_, i) => `Thing ${i}`).join(),
    };
    expect(validateVisit(long, TREK)).toEqual({
      included: 'Use at most 80 characters for each. Commas separate them.',
      bring: 'Use at most 20 of them.',
    });
    expect(validateVisit(long, PLAY)).toEqual({});
  });
});
