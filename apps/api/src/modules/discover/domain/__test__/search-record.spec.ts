import { describe, expect, it } from 'vitest';
import { isSearch, toSearchRecord } from '@/modules/discover/domain/search-record.js';

describe('what is kept of a search', () => {
  it('is what somebody looked for, written the same way however it was typed', () => {
    const looked = { words: 'pottery', city: 'Bengaluru', kind: '' };
    expect(toSearchRecord({ q: 'Pottery', city: 'Bangalore' })).toEqual(looked);
    expect(toSearchRecord({ q: ' the POTTERY ', city: 'bengaluru' })).toEqual(looked);
    expect(toSearchRecord({ category: 'outdoors', type: 'treks' })).toEqual({
      words: '',
      city: '',
      kind: 'treks',
    });
  });

  it.each([
    'asha@example.test',
    '98765 43210',
    '4111-1111-1111-1111',
    'call 9876543210',
    '98765.43210',
    '(98765) 43210',
    '98765,43210',
    '९८७६५४३२१०',
  ])('is not what could tell who somebody is: %s', (q) => {
    expect(toSearchRecord({ q })).toEqual({ words: '', city: '', kind: '' });
    expect(toSearchRecord({ city: q }).city).toBe('');
  });

  it('is a year or an age, which are no secrets, and never a whole page', () => {
    expect(toSearchRecord({ q: 'nye 2026' }).words).toBe('nye 2026');
    expect(toSearchRecord({ q: 'x'.repeat(200) }).words).toHaveLength(60);
  });

  it('never ends in half a letter, or two searches would be the same row for the database', () => {
    const cut = ['\u{10400}', '\u{1D400}'].map(
      (letter) => toSearchRecord({ q: 'a'.repeat(59) + letter }).words,
    );
    expect(cut.every((words) => words.isWellFormed())).toBe(true);
    expect(new Set(cut).size).toBe(2);
  });

  it('is only letters, digits and spaces, also of a place that we do not know', () => {
    expect(toSearchRecord({ city: 'Pu\u001b[2Jne \u202eabc' }).city).toBe('pu 2jne abc');
  });

  it('needs a question', () => {
    expect([
      isSearch({}),
      isSearch({ q: 'jazz' }),
      isSearch({ maxPriceMinor: 0 }),
      isSearch({ level: 'easy' }),
    ]).toEqual([false, true, true, true]);
  });
});
