import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { AUDIT_ACTION, type EventSetup, PERMISSION } from '@kataar/shared';
import { PERSON_KIND } from '@/common/constants/people.js';
import { eventPeople, events, mediaFiles } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import {
  normalizeName,
  assertNamesDiffer,
  assignIds,
} from '@/modules/catalog/domain/event-people.js';
import { assertNotCancelled, assertUnchanged } from '@/modules/catalog/domain/event-rules.js';
import type { PeopleDto, SponsorDto } from '@/modules/catalog/dto/event-people.dto.js';
import { SetupsService } from '@/modules/catalog/services/setups.service.js';
import type { Kind, Row, WhichDates } from '@/modules/catalog/types/services.js';
import { GreetingsService } from '@/modules/greetings/services/greetings.service.js';
import { PicturesService } from '@/modules/media/services/pictures.service.js';

const WITHOUT_PICTURE = { pictureId: null, pictureWidth: null, pictureHeight: null };

/** Who is on stage and who pays for it: the only writer of `event_people`, and of the names that Explore reads. */
@Injectable()
export class PeopleService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly setups: SetupsService,
    private readonly pictures: PicturesService,
    private readonly greetings: GreetingsService,
    private readonly storage: MediaStorage,
  ) {}

  /** At any time, also while it sells: a bill changes until the evening itself. */
  change(
    principal: Principal,
    eventId: string,
    { version, ...lists }: PeopleDto,
    which: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const { event, others } = await this.setups.lock(tx, eventId, which);
      assertNotCancelled(event.cancelledAt);
      assertUnchanged(event.version, version);
      const ids = [event, ...others].map(({ id }) => id);
      const before = await peopleForAudit(tx, ids);
      await this.replace(tx, principal, ids, lists);
      const after = await peopleForAudit(tx, ids);
      // Somebody may have bought because of a name, or followed a link, so what stood there stays on record
      for (const id of ids) {
        await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_PEOPLE_CHANGED, id, {
          performers: after(id, PERSON_KIND.PERFORMER),
          performersBefore: before(id, PERSON_KIND.PERFORMER),
          sponsors: after(id, PERSON_KIND.SPONSOR),
          sponsorsBefore: before(id, PERSON_KIND.SPONSOR),
        });
      }
      return this.setups.find(tx, eventId);
    });
  }

  /** Gives all these events the same lists. The first is the one that was addressed: ids belong to its entries, and pictures that nobody speaks of are its pictures. A list left out stays as it is. */
  async replace(
    tx: Tx,
    principal: Principal,
    eventIds: string[],
    { performers, sponsors }: Partial<PeopleDto>,
  ): Promise<void> {
    if (performers) {
      await this.replaceKind(tx, principal, eventIds, PERSON_KIND.PERFORMER, performers);
      await tx
        .update(events)
        .set({ performerNames: performers.map(({ name }) => name) })
        .where(inArray(events.id, eventIds));
    }
    if (sponsors) {
      await this.replaceKind(tx, principal, eventIds, PERSON_KIND.SPONSOR, sponsors);
    }
  }

  /** For new dates, one statement for all of them. Everybody keeps the id, and the names in `events` were copied with the event. */
  async copy(tx: Tx, from: string, to: string[]): Promise<void> {
    // On its own and first: Kataar may be taking a picture down at this moment, and the next statement then sees that it is gone
    const shown = tx
      .select({ id: eventPeople.pictureId })
      .from(eventPeople)
      .where(and(eq(eventPeople.eventId, from), isNotNull(eventPeople.pictureId)));
    await tx
      .select({ id: mediaFiles.id })
      .from(mediaFiles)
      .where(inArray(mediaFiles.id, shown))
      .orderBy(asc(mediaFiles.id))
      .for('key share');
    await tx.execute(sql`
      insert into event_people (org_id, event_id, id, kind, position, name, role, picture_id, picture_width, picture_height, link)
      select one.org_id, date.id, one.id, one.kind, one.position, one.name, one.role, one.picture_id, one.picture_width, one.picture_height, one.link
      from event_people one cross join unnest(${sql.param(to)}::uuid[]) date (id)
      where one.event_id = ${from}`);
  }

  /** Everybody on an event who has a picture, performers first, in the order of the bill. */
  async withPicture(
    tx: Tx,
    eventId: string,
  ): Promise<{ id: string; name: string; pictureId: string }[]> {
    const { id, name, pictureId, kind, position } = eventPeople;
    const rows = await tx
      .select({ id, name, pictureId })
      .from(eventPeople)
      .where(and(eq(eventPeople.eventId, eventId), isNotNull(pictureId)))
      .orderBy(asc(kind), asc(position));
    return rows.flatMap((one) =>
      one.pictureId === null ? [] : [{ ...one, pictureId: one.pictureId }],
    );
  }

  /** Nobody of this organization shows the picture any more. Answers on which events somebody did. */
  async withoutPicture(tx: Tx, pictureId: string): Promise<string[]> {
    const rows = await tx
      .update(eventPeople)
      .set(WITHOUT_PICTURE)
      .where(eq(eventPeople.pictureId, pictureId))
      .returning({ eventId: eventPeople.eventId });
    return [...new Set(rows.map(({ eventId }) => eventId))];
  }

  private async replaceKind(
    tx: Tx,
    principal: Principal,
    eventIds: string[],
    kind: Kind,
    sent: SponsorDto[],
  ): Promise<void> {
    assertNamesDiffer(sent);
    const { orgId } = principal;
    const saved = await tx
      .select()
      .from(eventPeople)
      .where(and(inArray(eventPeople.eventId, eventIds), eq(eventPeople.kind, kind)));
    const savedOf = Map.groupBy(saved, ({ eventId }) => eventId);
    const ofFirst = savedOf.get(eventIds[0]!) ?? [];
    const list = await this.withPictures(
      tx,
      assignIds(sent, ofFirst, () => randomUUID()),
      ofFirst,
    );
    const rows = eventIds.flatMap((eventId) =>
      assignIds(list, savedOf.get(eventId) ?? [], ({ id }) => id).map((one, position) => ({
        ...one,
        orgId,
        eventId,
        kind,
        position,
      })),
    );

    const nameNow = new Map(
      rows.map(({ eventId, id, name }) => [`${eventId} ${id}`, normalizeName(name)]),
    );
    const isGone = ({ eventId, id }: Row) => !nameNow.has(`${eventId} ${id}`);
    // Another date gave this entry to somebody else, and now it is given back. Nobody sees that on the page of this date, so what they sent goes
    const nameBefore = new Map(ofFirst.map(({ id, name }) => [id, normalizeName(name)]));
    const wasSomebodyElse = ({ eventId, id, name }: Row) =>
      ![nameNow.get(`${eventId} ${id}`), nameBefore.get(id)].includes(normalizeName(name));
    for (const [eventId, theirs] of Map.groupBy(
      saved.filter((one) => isGone(one) || wasSomebodyElse(one)),
      (one) => one.eventId,
    )) {
      const idsOf = (those: Row[]) => those.map(({ id }) => id);
      if (kind === PERSON_KIND.PERFORMER) {
        await this.greetings.leave(tx, principal, eventId, idsOf(theirs));
      }
      await tx
        .delete(eventPeople)
        .where(
          and(
            eq(eventPeople.eventId, eventId),
            inArray(eventPeople.id, idsOf(theirs.filter(isGone))),
          ),
        );
    }
    if (rows.length > 0) {
      const { position, name, role, link, pictureId, pictureWidth, pictureHeight } = eventPeople;
      const set = Object.fromEntries(
        Object.entries({ position, name, role, link, pictureId, pictureWidth, pictureHeight }).map(
          ([key, column]) => [key, sql`excluded.${sql.identifier(column.name)}`],
        ),
      );
      // Never deleted and written again: what refers to an entry would go with it
      await tx
        .insert(eventPeople)
        .values(rows)
        .onConflictDoUpdate({ target: [eventPeople.eventId, eventPeople.id], set });
    }
    const shown = new Set(rows.map((one) => one.pictureId));
    for (const id of new Set(saved.flatMap((one) => one.pictureId ?? []))) {
      if (!shown.has(id)) {
        await this.pictures.letGo(tx, orgId, id);
      }
    }
  }

  /** Each picture is taken once, also one that stays: Kataar may be taking it down at this moment. */
  private async withPictures(tx: Tx, entries: (SponsorDto & { id: string })[], saved: Row[]) {
    const before = new Map(saved.map(({ id, pictureId }) => [id, pictureId]));
    const list = entries.map(({ id, name, role, link, pictureId }) => {
      // With the storage off a form sees no pictures. What it sends back is not a wish to take them away
      const isWish = pictureId !== undefined && (pictureId !== null || this.storage.isOn);
      return {
        id,
        name,
        role: role ?? null,
        link: link ?? null,
        isWish,
        pictureId: isWish ? pictureId : (before.get(id) ?? null),
      };
    });
    const wishes = new Set(list.flatMap(({ isWish, pictureId }) => (isWish && pictureId) || []));
    const taken = new Map<string, { width: number; height: number }>();
    for (const id of new Set(list.flatMap(({ pictureId }) => pictureId ?? []))) {
      try {
        taken.set(id, await this.pictures.take(tx, id));
      } catch (error) {
        // Whoever did not speak of it is not refused because it has just been taken down
        if (wishes.has(id) || !(error instanceof NotFoundException)) {
          throw error;
        }
      }
    }
    return list.map(({ isWish: _isWish, pictureId, ...one }) => {
      const size = pictureId === null ? undefined : taken.get(pictureId);
      return {
        ...one,
        pictureId: size ? pictureId : null,
        pictureWidth: size?.width ?? null,
        pictureHeight: size?.height ?? null,
      };
    });
  }
}

/** Who stands on these events at this moment, as Activity keeps it. */
const peopleForAudit = async (tx: Tx, eventIds: string[]) => {
  const { eventId, kind, name, link, pictureId, position } = eventPeople;
  const rows = await tx
    .select({ eventId, kind, name, link, pictureId })
    .from(eventPeople)
    .where(inArray(eventId, eventIds))
    .orderBy(asc(position));
  return (id: string, which: Kind) =>
    rows
      .filter((one) => one.eventId === id && one.kind === which)
      .map((one) => ({ name: one.name, link: one.link, pictureId: one.pictureId }));
};
