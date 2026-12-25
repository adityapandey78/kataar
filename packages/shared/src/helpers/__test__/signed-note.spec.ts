import { describe, expect, it } from 'vitest';
import type { Note } from '../../types/helpers.ts';
import { noteKey, readNote, signNote } from '../signed-note.ts';

const key = await noteKey('a-secret-of-at-least-32-characters');
const now = new Date('2027-01-10T12:00:00Z');
const note: Note = {
  purpose: 'place',
  eventId: 'event-1',
  buyerId: 'buyer-1',
  number: 7,
  until: now.getTime() + 1000,
};

describe('signed notes', () => {
  it('come back as they were signed', async () => {
    expect(await readNote(key, 'place', await signNote(key, note), now)).toEqual(note);
  });

  it('are refused for another purpose, once over, and when signed with another secret', async () => {
    const signed = await signNote(key, note);
    expect(await readNote(key, 'admission', signed, now)).toBeNull();
    expect(await readNote(key, 'place', signed, new Date(note.until))).toBeNull();
    expect(
      await readNote(
        await noteKey('another-secret-of-32-characters-or-more'),
        'place',
        signed,
        now,
      ),
    ).toBeNull();
  });

  it('are refused when anything in them was changed', async () => {
    const [body = '', signature = ''] = (await signNote(key, note)).split('.');
    const better = btoa(JSON.stringify({ ...note, number: 1 })).replaceAll('=', '');
    expect(await readNote(key, 'place', `${better}.${signature}`, now)).toBeNull();
    expect(await readNote(key, 'place', `${body}.${signature.slice(1)}`, now)).toBeNull();
  });

  it('are refused with something added, or longer than any of ours', async () => {
    expect(await readNote(key, 'place', `${await signNote(key, note)}.AAAA`, now)).toBeNull();
    expect(
      await readNote(
        key,
        'place',
        await signNote(key, { ...note, buyerId: 'a'.repeat(1024) }),
        now,
      ),
    ).toBeNull();
  });

  it.each(['', '.', 'a.b', 'not base64!.x'])(
    'are refused when they are no notes: %.20s',
    async (text) => {
      expect(await readNote(key, 'place', text, now)).toBeNull();
    },
  );
});
