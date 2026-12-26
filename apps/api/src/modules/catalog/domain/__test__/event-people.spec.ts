import { describe, expect, it } from 'vitest';
import {
  normalizeName,
  assertNamesDiffer,
  assignIds,
  findLeavers,
} from '@/modules/catalog/domain/event-people.js';

describe("the ids of an event's people", () => {
  const saved = [
    { id: 'a', name: 'Arjun Rao' },
    { id: 'm', name: 'Meera' },
  ];
  /** A new id is the name in capitals, so that a test can tell it. */
  const idsOf = (...entries: { id?: string; name: string }[]) =>
    assignIds(entries, saved, ({ name }) => name.toUpperCase()).map(({ id }) => id);

  it('stay when they are sent back, in another order and under another name', () => {
    expect(idsOf({ id: 'm', name: 'Meera Joshi' }, { id: 'a', name: 'Arjun Rao' })).toEqual([
      'm',
      'a',
    ]);
  });

  it('stay for the same name when nobody sends them, however it is written', () => {
    expect(idsOf({ name: 'MEERA' }, { name: 'Tara' }, { name: 'arjun rao' })).toEqual([
      'm',
      'TARA',
      'a',
    ]);
  });

  it('belong to whoever sends them, also when another entry has taken over the name', () => {
    expect(idsOf({ name: 'Meera' }, { id: 'm', name: 'Meera Joshi' })).toEqual(['MEERA', 'm']);
  });

  it('are never made up by a client, and never the same twice', () => {
    expect(idsOf({ id: 'of-somebody-else', name: 'Tara' })).toEqual(['TARA']);
    expect(idsOf({ id: 'a', name: 'Arjun Rao' }, { id: 'a', name: 'Tara' })).toEqual(['a', 'TARA']);
  });

  it('leave everything else of an entry alone', () => {
    expect(assignIds([{ name: 'Meera', role: 'Sitar' }], saved, () => 'new')).toEqual([
      { id: 'm', name: 'Meera', role: 'Sitar' },
    ]);
  });
});

describe('normalizeName', () => {
  it.each([
    ['two spaces', 'Arjun  Rao'],
    ['a space that does not break', 'Arjun\u00A0Rao'],
    ['a space of no width', 'Arj\u200Bun Rao'],
    ['a soft hyphen and a joiner', 'Ar\u00ADjun\u2060 Rao'],
    ['a mark that turns the direction', '\u202AArjun Rao\u202C'],
    ['a control character', 'Arjun\u0007 Rao'],
    ['a line break', 'Arjun\nRao'],
    ['the mark at the start of a file', 'Ar\uFEFFjun Rao'],
    ['wide letters', 'Ａｒｊｕｎ Rao'],
    ['spaces around it', '\u200B ARJUN RAO \u200B'],
  ])('sees through %s', (_what, name) => expect(normalizeName(name)).toBe('arjun rao'));

  it('leaves different names different', () => {
    expect(normalizeName('Beyoncé')).not.toBe(normalizeName('Beyonce'));
    expect(normalizeName('ArjunRao')).not.toBe(normalizeName('Arjun Rao'));
  });
});

describe('assertNamesDiffer', () => {
  it('refuses one name twice, however it is written', () => {
    expect(() => assertNamesDiffer([{ name: 'Meera' }, { name: 'Arjun' }])).not.toThrow();
    expect(() => assertNamesDiffer([{ name: 'Meera' }, { name: 'MEERA' }])).toThrow(
      expect.objectContaining({ code: 'event.name_twice', details: { name: 'MEERA' } }),
    );
  });
});

const person = (eventId: string, id: string, name: string) => ({ eventId, id, name });

describe('findLeavers', () => {
  const onFirst = [person('first', 'a', 'Arjun Rao'), person('first', 'm', 'Meera')];

  it('finds whoever is not in the new list, on each event', () => {
    const saved = [...onFirst, person('second', 'a', 'Arjun Rao')];
    expect(findLeavers(saved, [person('first', 'm', 'Meera')], onFirst)).toEqual([
      { eventId: 'first', id: 'a', isGone: true },
      { eventId: 'second', id: 'a', isGone: true },
    ]);
  });

  it('takes a new name for a corrected one, unless another date had somebody else there', () => {
    const saved = [...onFirst, person('second', 'a', 'Arjun Rao'), person('second', 'm', 'Tara')];
    const next = ['first', 'second'].flatMap((eventId) => [
      person(eventId, 'a', 'Arjun Rao Trio'),
      person(eventId, 'm', 'Meera'),
    ]);
    expect(findLeavers(saved, next, onFirst)).toEqual([
      { eventId: 'second', id: 'm', isGone: false },
    ]);
  });
});
