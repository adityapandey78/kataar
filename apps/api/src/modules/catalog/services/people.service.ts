import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { EventSetup } from '@kataar/shared';
import type { Tx } from '@/common/db/db.js';
import { eventPeople, events } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { assertNamesDiffer, withIds } from '@/modules/catalog/domain/event-people.js';
import type { PeopleDto, SponsorDto } from '@/modules/catalog/dto/event-people.dto.js';
import { SetupsService, type WhichDates } from '@/modules/catalog/services/setups.service.js';
import { PicturesService } from '@/modules/media/services/pictures.service.js';

type Row = typeof eventPeople.$inferSelect;
type Kind = Row['kind'];

const WITHOUT_PICTURE = { pictureId: null, pictureWidth: null, pictureHeight: null };

/** Who is on stage and who pays for it: the only writer of `event_people`, and of the names that Explore reads. */
@Injectable()
export class PeopleService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly setups: SetupsService,
    private readonly pictures: PicturesService,
    private readonly storage: MediaStorage,
  ) {}

  /** At any time, also while it sells: a bill changes until the evening itself. */
  change(principal: Principal, eventId: string, lists: PeopleDto, which: WhichDates): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const { orgId } = principal;
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const { event, others } = await this.setups.lock(tx, eventId, which);
      const all = [event, ...others];
      await this.replace(tx, orgId, all.map(({ id }) => id), lists);
      // Somebody may have bought because of a name, so who stood there stays on record
      for (const before of all) {
        await this.setups.record(tx, principal, 'event.people_changed', before.id, { performers: names(lists.performers), performersBefore: names(before.performers), sponsors: names(lists.sponsors), sponsorsBefore: names(before.sponsors) });
      }
      return this.setups.find(tx, eventId);
    });
  }

  /** Gives all these events the same lists. The first is the one that was addressed: ids belong to its entries, and pictures that nobody speaks of are its pictures. A list left out stays as it is. */
  async replace(tx: Tx, orgId: string, eventIds: string[], { performers, sponsors }: Partial<PeopleDto>): Promise<void> {
    if (performers) await this.replaceKind(tx, orgId, eventIds, 'performer', performers);
    if (sponsors) await this.replaceKind(tx, orgId, eventIds, 'sponsor', sponsors);
    if (performers) await tx.update(events).set({ performerNames: names(performers) }).where(inArray(events.id, eventIds));
  }

  /** For new dates, one statement for all of them. Everybody keeps the id, and the names in `events` were copied with the event. */
  async copy(tx: Tx, from: string, to: string[]): Promise<void> {
    await tx.execute(sql`
      insert into event_people (org_id, event_id, id, kind, position, name, role, picture_id, picture_width, picture_height, link)
      select one.org_id, date.id, one.id, one.kind, one.position, one.name, one.role, one.picture_id, one.picture_width, one.picture_height, one.link
      from event_people one cross join unnest(${sql.param(to)}::uuid[]) date (id)
      where one.event_id = ${from}`);
  }

  /** What stands next to a name on an event, on stage or as a sponsor. */
  async picturesOf(tx: Tx, eventId: string, name: string): Promise<string[]> {
    const rows = await tx.select({ id: eventPeople.pictureId }).from(eventPeople).where(and(eq(eventPeople.eventId, eventId), eq(sql`lower(${eventPeople.name})`, name.toLowerCase())));
    return [...new Set(rows.flatMap(({ id }) => id ?? []))];
  }

  /** Nobody of this organization shows the picture any more. Answers on which events somebody did. */
  async withoutPicture(tx: Tx, pictureId: string): Promise<string[]> {
    const rows = await tx.update(eventPeople).set(WITHOUT_PICTURE).where(eq(eventPeople.pictureId, pictureId)).returning({ eventId: eventPeople.eventId });
    return [...new Set(rows.map(({ eventId }) => eventId))];
  }

  private async replaceKind(tx: Tx, orgId: string, eventIds: string[], kind: Kind, sent: SponsorDto[]): Promise<void> {
    assertNamesDiffer(sent);
    const saved = await tx.select().from(eventPeople).where(and(inArray(eventPeople.eventId, eventIds), eq(eventPeople.kind, kind)));
    const savedOf = Map.groupBy(saved, ({ eventId }) => eventId);
    const ofFirst = savedOf.get(eventIds[0]!) ?? [];
    const list = await this.withPictures(tx, withIds(sent, ofFirst, () => randomUUID()), ofFirst);
    const rows = eventIds.flatMap((eventId) => withIds(list, savedOf.get(eventId) ?? [], ({ id }) => id).map((one, position) => ({ ...one, orgId, eventId, kind, position })));

    const kept = new Set(rows.map(({ eventId, id }) => `${eventId} ${id}`));
    const gone = saved.filter(({ eventId, id }) => !kept.has(`${eventId} ${id}`));
    for (const [eventId, theirs] of Map.groupBy(gone, (one) => one.eventId)) {
      await tx.delete(eventPeople).where(and(eq(eventPeople.eventId, eventId), inArray(eventPeople.id, theirs.map(({ id }) => id))));
    }
    if (rows.length > 0) {
      const { position, name, role, link, pictureId, pictureWidth, pictureHeight } = eventPeople;
      const set = Object.fromEntries(Object.entries({ position, name, role, link, pictureId, pictureWidth, pictureHeight }).map(([key, column]) => [key, sql`excluded.${sql.identifier(column.name)}`]));
      // Never deleted and written again: what refers to an entry would go with it
      await tx.insert(eventPeople).values(rows).onConflictDoUpdate({ target: [eventPeople.eventId, eventPeople.id], set });
    }
    const shown = new Set(rows.map((one) => one.pictureId));
    for (const id of new Set(saved.flatMap((one) => one.pictureId ?? []))) if (!shown.has(id)) await this.pictures.letGo(tx, orgId, id);
  }

  /** Each picture is taken once, also one that stays: Kataar may be taking it down at this moment. */
  private async withPictures(tx: Tx, entries: (SponsorDto & { id: string })[], saved: Row[]) {
    const before = new Map(saved.map(({ id, pictureId }) => [id, pictureId]));
    const list = entries.map(({ id, name, role, link, pictureId }) => {
      // With the storage off a form sees no pictures. What it sends back is not a wish to take them away
      const isWish = pictureId !== undefined && (pictureId !== null || this.storage.isOn);
      return { id, name, role: role ?? null, link: link ?? null, pictureId: isWish ? pictureId : (before.get(id) ?? null) };
    });
    const taken = new Map<string, { width: number; height: number }>();
    for (const id of new Set(list.flatMap(({ pictureId }) => pictureId ?? []))) taken.set(id, await this.pictures.take(tx, id));
    return list.map((one) => {
      const size = one.pictureId === null ? undefined : taken.get(one.pictureId);
      return { ...one, pictureWidth: size?.width ?? null, pictureHeight: size?.height ?? null };
    });
  }
}

const names = (people: { name: string }[]) => people.map(({ name }) => name);
