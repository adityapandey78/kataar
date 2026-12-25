import { DomainError } from '@/common/errors/domain-error.js';

interface Entry {
  id?: string | undefined;
  name: string;
}

const key = ({ name }: Entry) => name.toLowerCase();

/** Nobody can tell two of the same name apart, and neither can a list that is saved without ids. */
export function assertNamesDiffer(entries: Entry[]): void {
  const names = new Set<string>();
  for (const entry of entries) {
    if (names.has(key(entry))) throw new DomainError('event.name_twice', `"${entry.name}" is in the list twice`, { name: entry.name });
    names.add(key(entry));
  }
}

/**
 * Gives every entry of a new list the id that it had: what others keep for an entry, by its id, outlives a new order and a corrected name.
 * An id that this event does not know counts for nothing, because a client may send any. Without one, the name decides.
 */
export function withIds<T extends Entry>(entries: T[], saved: { id: string; name: string }[], fresh: (entry: T) => string): (T & { id: string })[] {
  const free = new Map(saved.map((one) => [one.id, one]));
  const take = (one: { id: string } | undefined) => {
    if (one) free.delete(one.id);
    return one?.id;
  };
  const byId = entries.map(({ id }) => take(id === undefined ? undefined : free.get(id)));
  return entries.map((entry, at) => ({ ...entry, id: byId[at] ?? take([...free.values()].find((one) => key(one) === key(entry))) ?? fresh(entry) }));
}
