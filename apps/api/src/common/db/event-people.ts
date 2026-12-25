import { asc, inArray } from 'drizzle-orm';
import type { EventPeople } from '@kataar/shared';
import { PERSON_KIND } from '@/common/constants/people.js';
import { eventPeople } from '@/common/db/schema/index.js';
import type { MediaStorage } from '@/common/storage/media-storage.js';
import type { Tx } from '@/common/types/db.js';

/** Whom these events name, as everybody reads it. An event that names nobody has two empty lists. */
export const peopleOf = async (
  tx: Tx,
  storage: MediaStorage,
  eventIds: string[],
): Promise<(eventId: string) => EventPeople> => {
  const rows = await tx
    .select()
    .from(eventPeople)
    .where(inArray(eventPeople.eventId, eventIds))
    .orderBy(asc(eventPeople.position));
  const byEvent = Map.groupBy(rows, ({ eventId }) => eventId);
  return (eventId) => {
    const all = (byEvent.get(eventId) ?? []).map(
      ({ kind, id, name, role, link, pictureId, pictureWidth, pictureHeight }) => ({
        kind,
        link,
        person: {
          id,
          name,
          role,
          picture: storage.toPicture({ id: pictureId, width: pictureWidth, height: pictureHeight }),
        },
      }),
    );
    return {
      performers: all
        .filter(({ kind }) => kind === PERSON_KIND.PERFORMER)
        .map(({ person }) => person),
      sponsors: all
        .filter(({ kind }) => kind === PERSON_KIND.SPONSOR)
        .map(({ person, link }) => ({ ...person, link })),
    };
  };
};
