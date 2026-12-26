import { EVENT_ERROR } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';
import type { NamedEntry, PersonOnEvent } from '@/modules/catalog/types/domain.js';

/** A name as people read it: two spaces, a character that nobody can see or other capitals make no other name. */
export const normalizeName = (name: string): string =>
  name
    .normalize('NFKC')
    .replaceAll(/\p{Default_Ignorable_Code_Point}|(?!\s)\p{Cc}/gu, '')
    .replaceAll(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** Nobody can tell two of the same name apart, and neither can a list that is saved without ids. */
export const assertNamesDiffer = (entries: NamedEntry[]): void => {
  const names = new Set<string>();
  for (const { name } of entries) {
    if (names.has(name.toLowerCase())) {
      throw new DomainError(EVENT_ERROR.NAME_TWICE, `"${name}" is in the list twice`, { name });
    }
    names.add(name.toLowerCase());
  }
};

/**
 * Gives every entry of a new list the id that it had: what others keep for an entry, by its id, outlives a new order and a corrected name.
 * An id that this event does not know counts for nothing, because a client may send any. Without one, the name decides.
 */
export const assignIds = <T extends NamedEntry>(
  entries: T[],
  saved: { id: string; name: string }[],
  createId: (entry: T) => string,
): (T & { id: string })[] => {
  const unclaimed = new Map(saved.map(({ id, name }) => [id, name.toLowerCase()]));
  const claim = (id: string | undefined) =>
    id !== undefined && unclaimed.delete(id) ? id : undefined;
  const claimByName = (name: string) =>
    claim([...unclaimed].find(([, savedName]) => savedName === name.toLowerCase())?.[0]);

  // All ids before any name, so that no name takes the entry that another one asks for by its id
  const claimedIds = entries.map(({ id }) => claim(id));
  return entries.map((entry, index) => ({
    ...entry,
    id: claimedIds[index] ?? claimByName(entry.name) ?? createId(entry),
  }));
};

/**
 * Who no longer stands on an event once `next` replaces `saved`. `isGone`: their entry is deleted. Otherwise it goes on, and stands for somebody else.
 * A new name for the same entry can also be a corrected one. It is, when the first event had the same name for it before (`savedOnFirst`): that is the page somebody edited.
 */
export const findLeavers = (
  saved: PersonOnEvent[],
  next: PersonOnEvent[],
  savedOnFirst: PersonOnEvent[],
): { eventId: string; id: string; isGone: boolean }[] => {
  const nextNames = new Map(next.map((person) => [entryKey(person), normalizeName(person.name)]));
  const namesOnFirst = new Map(savedOnFirst.map(({ id, name }) => [id, normalizeName(name)]));

  return saved.flatMap((person) => {
    const { eventId, id } = person;
    const name = normalizeName(person.name);
    const isGone = !nextNames.has(entryKey(person));
    const keepsName = name === nextNames.get(entryKey(person));
    const isCorrected = name === namesOnFirst.get(id);
    const isStillThere = !isGone && (keepsName || isCorrected);
    return isStillThere ? [] : [{ eventId, id, isGone }];
  });
};

const entryKey = ({ eventId, id }: PersonOnEvent) => `${eventId} ${id}`;
