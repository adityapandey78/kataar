import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { mapValues } from 'es-toolkit';
import { AUDIT_ACTION, type EventSetup, PERMISSION } from '@kataar/shared';
import { PERSON_KIND, type PersonKind } from '@/common/constants/people.js';
import { eventPeople, events, mediaFiles } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import {
  assertNamesDiffer,
  assignIds,
  findLeavers,
} from '@/modules/catalog/domain/event-people.js';
import { assertIsLatestVersion, assertNotCancelled } from '@/modules/catalog/domain/event-state.js';
import type { PeopleDto, SponsorDto } from '@/modules/catalog/dto/event-people.dto.js';
import { isMediaChoice } from '@/modules/catalog/helpers/media-choice.js';
import { SetupsService } from '@/modules/catalog/services/setups.service.js';
import type { PersonRow, WhichDates } from '@/modules/catalog/types/services.js';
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
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const { event, others } = await this.setups.lock(tx, eventId, scope);
      assertNotCancelled(event.cancelledAt);
      assertIsLatestVersion(event.version, version);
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
      await this.replaceList(tx, principal, eventIds, PERSON_KIND.PERFORMER, performers);
      await tx
        .update(events)
        .set({ performerNames: performers.map(({ name }) => name) })
        .where(inArray(events.id, eventIds));
    }
    if (sponsors) {
      await this.replaceList(tx, principal, eventIds, PERSON_KIND.SPONSOR, sponsors);
    }
  }

  /** For new dates, one statement for all of them. Everybody keeps the id, and the names in `events` were copied with the event. */
  async copyToDates(tx: Tx, fromId: string, toIds: string[]): Promise<void> {
    // On its own and first: Kataar may be taking a picture down at this moment, and the next statement then sees that it is gone
    const pictureIds = tx
      .select({ id: eventPeople.pictureId })
      .from(eventPeople)
      .where(and(eq(eventPeople.eventId, fromId), isNotNull(eventPeople.pictureId)));
    await tx
      .select({ id: mediaFiles.id })
      .from(mediaFiles)
      .where(inArray(mediaFiles.id, pictureIds))
      .orderBy(asc(mediaFiles.id))
      .for('key share');
    await tx.execute(sql`
      insert into event_people (org_id, event_id, id, kind, position, name, role, picture_id, picture_width, picture_height, link)
      select person.org_id, date.id, person.id, person.kind, person.position, person.name, person.role, person.picture_id, person.picture_width, person.picture_height, person.link
      from event_people person cross join unnest(${sql.param(toIds)}::uuid[]) date (id)
      where person.event_id = ${fromId}`);
  }

  /** Everybody on an event who has a picture, performers first, in the order of the bill. */
  async findWithPicture(
    tx: Tx,
    eventId: string,
  ): Promise<{ id: string; name: string; pictureId: string }[]> {
    const { id, name, pictureId, kind, position } = eventPeople;
    const people = await tx
      .select({ id, name, pictureId })
      .from(eventPeople)
      .where(and(eq(eventPeople.eventId, eventId), isNotNull(pictureId)))
      .orderBy(asc(kind), asc(position));
    return people.flatMap((person) =>
      person.pictureId === null ? [] : [{ ...person, pictureId: person.pictureId }],
    );
  }

  /** Nobody of this organization shows the picture any more. Answers on which events somebody did. */
  async removePicture(tx: Tx, pictureId: string): Promise<string[]> {
    const rows = await tx
      .update(eventPeople)
      .set(WITHOUT_PICTURE)
      .where(eq(eventPeople.pictureId, pictureId))
      .returning({ eventId: eventPeople.eventId });
    return [...new Set(rows.map(({ eventId }) => eventId))];
  }

  private async replaceList(
    tx: Tx,
    principal: Principal,
    eventIds: string[],
    kind: PersonKind,
    sent: SponsorDto[],
  ): Promise<void> {
    assertNamesDiffer(sent);
    const { orgId } = principal;
    const saved = await tx
      .select()
      .from(eventPeople)
      .where(and(inArray(eventPeople.eventId, eventIds), eq(eventPeople.kind, kind)));
    const savedByEvent = Map.groupBy(saved, ({ eventId }) => eventId);
    const savedOnFirst = savedByEvent.get(eventIds[0]!) ?? [];

    const sentWithIds = assignIds(sent, savedOnFirst, () => randomUUID());
    const list = await this.takePictures(tx, sentWithIds, savedOnFirst);
    const next = eventIds.flatMap((eventId) =>
      assignIds(list, savedByEvent.get(eventId) ?? [], ({ id }) => id).map((person, position) => ({
        ...person,
        orgId,
        eventId,
        kind,
        position,
      })),
    );

    const leavers = findLeavers(saved, next, savedOnFirst);
    for (const [eventId, leaversOfEvent] of Map.groupBy(leavers, (leaver) => leaver.eventId)) {
      await this.removeLeavers(tx, principal, eventId, kind, leaversOfEvent);
    }
    await upsertPeople(tx, next);
    await this.letGoOfUnusedPictures(tx, orgId, saved, next);
  }

  /** What they sent goes with them, also when their entry stays for somebody else. */
  private async removeLeavers(
    tx: Tx,
    principal: Principal,
    eventId: string,
    kind: PersonKind,
    leavers: { id: string; isGone: boolean }[],
  ): Promise<void> {
    if (kind === PERSON_KIND.PERFORMER) {
      const leaverIds = leavers.map(({ id }) => id);
      await this.greetings.removeOfPerformers(tx, principal, eventId, leaverIds);
    }
    const goneIds = leavers.filter(({ isGone }) => isGone).map(({ id }) => id);
    await tx
      .delete(eventPeople)
      .where(and(eq(eventPeople.eventId, eventId), inArray(eventPeople.id, goneIds)));
  }

  private async letGoOfUnusedPictures(
    tx: Tx,
    orgId: string,
    saved: PersonRow[],
    next: { pictureId: string | null }[],
  ): Promise<void> {
    const savedPictureIds = new Set(saved.flatMap(({ pictureId }) => pictureId ?? []));
    const nextPictureIds = new Set(next.map(({ pictureId }) => pictureId));
    for (const pictureId of savedPictureIds) {
      if (!nextPictureIds.has(pictureId)) {
        await this.pictures.letGo(tx, orgId, pictureId);
      }
    }
  }

  /** The list as it is saved, with a picture for everybody who chose one or had one. */
  private async takePictures(tx: Tx, entries: (SponsorDto & { id: string })[], saved: PersonRow[]) {
    const savedPictureIds = new Map(saved.map(({ id, pictureId }) => [id, pictureId]));
    const chosenIds = new Set<string>();
    const people = entries.map(({ id, name, role = null, link = null, pictureId: sentId }) => {
      if (!isMediaChoice(sentId, this.storage.isOn)) {
        return { id, name, role, link, pictureId: savedPictureIds.get(id) ?? null };
      }
      if (sentId !== null) {
        chosenIds.add(sentId);
      }
      return { id, name, role, link, pictureId: sentId };
    });

    const pictureIds = new Set(people.flatMap(({ pictureId }) => pictureId ?? []));
    const sizes = await this.takeSizes(tx, pictureIds, chosenIds);
    return people.map(({ pictureId, ...person }) => {
      const size = pictureId === null ? undefined : sizes.get(pictureId);
      return size
        ? { ...person, pictureId, pictureWidth: size.width, pictureHeight: size.height }
        : { ...person, ...WITHOUT_PICTURE };
    });
  }

  /** Each picture is taken once, also one that stays: Kataar may be taking it down at this moment. */
  private async takeSizes(
    tx: Tx,
    pictureIds: Set<string>,
    chosenIds: Set<string>,
  ): Promise<Map<string, { width: number; height: number }>> {
    const sizes = new Map<string, { width: number; height: number }>();
    for (const pictureId of pictureIds) {
      try {
        sizes.set(pictureId, await this.pictures.takeReady(tx, pictureId));
      } catch (error) {
        // Whoever did not speak of it is not refused because it has just been taken down
        const isJustGone = error instanceof NotFoundException && !chosenIds.has(pictureId);
        if (!isJustGone) {
          throw error;
        }
      }
    }
    return sizes;
  }
}

/** Never deleted and written again: what refers to an entry would go with it. */
const upsertPeople = async (tx: Tx, people: (typeof eventPeople.$inferInsert)[]): Promise<void> => {
  if (people.length === 0) {
    return;
  }
  const { position, name, role, link, pictureId, pictureWidth, pictureHeight } = eventPeople;
  const changing = { position, name, role, link, pictureId, pictureWidth, pictureHeight };
  await tx
    .insert(eventPeople)
    .values(people)
    .onConflictDoUpdate({
      target: [eventPeople.eventId, eventPeople.id],
      set: mapValues(changing, (column) => sql`excluded.${sql.identifier(column.name)}`),
    });
};

/** Who stands on these events at this moment, as Activity keeps it. */
const peopleForAudit = async (tx: Tx, eventIds: string[]) => {
  const { eventId, kind, name, link, pictureId, position } = eventPeople;
  const people = await tx
    .select({ eventId, kind, name, link, pictureId })
    .from(eventPeople)
    .where(inArray(eventId, eventIds))
    .orderBy(asc(position));
  return (ofEventId: string, ofKind: PersonKind) =>
    people
      .filter((person) => person.eventId === ofEventId && person.kind === ofKind)
      .map((person) => ({ name: person.name, link: person.link, pictureId: person.pictureId }));
};
