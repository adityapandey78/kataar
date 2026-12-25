import { describe, expect, it } from 'vitest';
import { assertNamesDiffer, withIds } from '@/modules/catalog/domain/event-people.js';

describe("the ids of an event's people", () => {
  const saved = [
    { id: 'a', name: 'Arjun Rao' },
    { id: 'm', name: 'Meera' },
  ];
  /** A new id is the name in capitals, so that a test can tell it. */
  const idsOf = (...entries: { id?: string; name: string }[]) => withIds(entries, saved, ({ name }) => name.toUpperCase()).map(({ id }) => id);

  it('stay when they are sent back, in another order and under another name', () => {
    expect(idsOf({ id: 'm', name: 'Meera Joshi' }, { id: 'a', name: 'Arjun Rao' })).toEqual(['m', 'a']);
  });

  it('stay for the same name when nobody sends them, however it is written', () => {
    expect(idsOf({ name: 'MEERA' }, { name: 'Tara' }, { name: 'arjun rao' })).toEqual(['m', 'TARA', 'a']);
  });

  it('belong to whoever sends them, also when another entry has taken over the name', () => {
    expect(idsOf({ name: 'Meera' }, { id: 'm', name: 'Meera Joshi' })).toEqual(['MEERA', 'm']);
  });

  it('are never made up by a client, and never the same twice', () => {
    expect(idsOf({ id: 'of-somebody-else', name: 'Tara' })).toEqual(['TARA']);
    expect(idsOf({ id: 'a', name: 'Arjun Rao' }, { id: 'a', name: 'Tara' })).toEqual(['a', 'TARA']);
  });

  it('leave everything else of an entry alone', () => {
    expect(withIds([{ name: 'Meera', role: 'Sitar' }], saved, () => 'new')).toEqual([{ id: 'm', name: 'Meera', role: 'Sitar' }]);
  });
});

describe('assertNamesDiffer', () => {
  it('refuses one name twice, however it is written', () => {
    expect(() => assertNamesDiffer([{ name: 'Meera' }, { name: 'Arjun' }])).not.toThrow();
    expect(() => assertNamesDiffer([{ name: 'Meera' }, { name: 'MEERA' }])).toThrow(expect.objectContaining({ code: 'event.name_twice', details: { name: 'MEERA' } }));
  });
});
