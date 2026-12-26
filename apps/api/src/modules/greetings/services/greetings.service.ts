import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { addMilliseconds } from 'date-fns';
import { and, asc, eq, inArray, type SQL } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  AUDIT_ACTOR_TYPE,
  AUDIT_TARGET_TYPE,
  type AuditAction,
  type Greeting,
  GREETING_ERROR,
  GREETING_STATE,
  type GreetingState,
  MAX_GREETINGS,
  MEDIA_FILE_STATUS,
  type NewGreeting,
  PERMISSION,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK } from '@/common/clock/clock.js';
import { PERSON_KIND } from '@/common/constants/people.js';
import { oneRow } from '@/common/db/db.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { greetingsOf, isGreetingOfPerson } from '@/common/db/greeting-of-person.js';
import { lockUntilCommit } from '@/common/db/lock-until-commit.js';
import {
  eventGreetings,
  eventPeople,
  events,
  mediaFiles,
  videoFile,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { DomainError } from '@/common/errors/domain-error.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { AuditActor } from '@/common/types/audit.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { ENV, type Env } from '@/config/env.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import {
  assertCanChangeGreeting,
  assertTakesGreetings,
  hashToken,
  LINK_MS,
  toGreetingLink,
  createToken,
  isLinkUsedUp,
} from '@/modules/greetings/domain/greeting-link.js';
import type { AskGreetingDto, ChangeGreetingDto } from '@/modules/greetings/dto/greeting.dto.js';
import { VideosService } from '@/modules/media/services/videos.service.js';

/** What an organizer does with the greetings of performers: asks for one, looks at it, and says whether buyers see it. */
@Injectable()
export class GreetingsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    private readonly videos: VideosService,
    private readonly storage: MediaStorage,
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async list(principal: Principal, eventId: string): Promise<{ greetings: Greeting[] }> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const event = await findEvent(tx, eventId);
      const rows = await selectGreetings(tx)
        .where(greetingsOf(tx, event))
        .orderBy(asc(eventGreetings.id));
      return { greetings: rows.map((row) => this.toGreeting(row)) };
    });
  }

  /** A link for one performer. This answer is the only place it ever stands. */
  async ask(
    principal: Principal,
    eventId: string,
    { performerId }: AskGreetingDto,
  ): Promise<NewGreeting> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    // Or somebody films a greeting for nothing
    await this.videos.assertOn();
    const { orgId } = principal;
    const now = this.clock.now();
    const token = createToken(orgId);
    const greeting = await this.tenantDb.withTenant(orgId, async (tx) => {
      assertTakesGreetings(await findEvent(tx, eventId), now);
      await lockUntilCommit(tx, eventId);
      const performer = await findPerformer(tx, eventId, performerId);
      await assertRoomForGreeting(tx, eventId);
      const { id } = oneRow(
        await tx
          .insert(eventGreetings)
          .values({
            orgId,
            eventId,
            personId: performerId,
            tokenHash: hashToken(token),
            linkExpiresAt: addMilliseconds(now, LINK_MS),
            createdAt: now,
          })
          .returning({ id: eventGreetings.id }),
      );
      await this.record(tx, principal, AUDIT_ACTION.GREETING_ASKED, id, { performer });
      return this.find(tx, id);
    });
    return { ...greeting, link: toGreetingLink(this.env.WEB_URL, token) };
  }

  async change(
    principal: Principal,
    id: string,
    { shown, onAllDates, words }: ChangeGreetingDto,
  ): Promise<Greeting> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const { performer, eventId, fileId, shownAt } = await lockGreeting(tx, id);
      assertCanChangeGreeting(await findEvent(tx, eventId));
      if (fileId === null) {
        throw new DomainError(GREETING_ERROR.NOT_THERE, 'This greeting has not arrived yet.');
      }
      if (shown) {
        await this.videos.takeReady(tx, fileId);
      }
      await tx
        .update(eventGreetings)
        .set({ shownAt: shown ? (shownAt ?? this.clock.now()) : null, onAllDates, words })
        .where(eq(eventGreetings.id, id));
      await this.record(tx, principal, AUDIT_ACTION.GREETING_CHANGED, id, { performer, shown });
      return this.find(tx, id);
    });
  }

  /** The link ends, or the greeting that came through it is gone. */
  async remove(principal: Principal, id: string): Promise<void> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    await this.tenantDb.withTenant(principal.orgId, async (tx) =>
      this.delete(tx, principal.orgId, auditActorFor(principal), await lockGreeting(tx, id)),
    );
  }

  /** Before these performers leave an event, and in that transaction. Their greetings go with them, and also their links. */
  async removeOfPerformers(
    tx: Tx,
    principal: Principal,
    eventId: string,
    performerIds: string[],
  ): Promise<void> {
    // Whoever asks one of them for a greeting at this moment is first, or finds nobody
    await lockUntilCommit(tx, eventId);
    const greetings = await lockGreetings(
      tx,
      and(eq(eventGreetings.eventId, eventId), inArray(eventGreetings.personId, performerIds)),
    );
    for (const greeting of greetings) {
      await this.delete(tx, principal.orgId, auditActorFor(principal), greeting);
    }
  }

  /** What only Kataar does, from the operator's commands. The event says whose greeting it is. */
  async takeDown(eventId: string, id: string): Promise<void> {
    const [event] = await this.tenantDb.asPublic((tx) =>
      tx
        .select({ id: events.id, seriesId: events.seriesId, orgId: events.orgId })
        .from(events)
        .where(eq(events.id, eventId)),
    );
    if (!event) {
      throw new NotFoundException('No published event has this id');
    }
    const { orgId } = event;
    await this.tenantDb.withTenant(orgId, async (tx) => {
      // An id of another event is a slip, and what it names stays
      const ofEvent = await selectGreetings(tx).where(
        and(eq(eventGreetings.id, id), greetingsOf(tx, event)),
      );
      if (ofEvent.length === 0) {
        throw new NotFoundException('This event has no such greeting');
      }
      await this.delete(tx, orgId, { type: AUDIT_ACTOR_TYPE.SYSTEM }, await lockGreeting(tx, id));
    });
  }

  private async delete(
    tx: Tx,
    orgId: string,
    actor: AuditActor,
    { id, performer, fileId }: LockedGreeting,
  ): Promise<void> {
    await tx.delete(eventGreetings).where(eq(eventGreetings.id, id));
    if (fileId !== null) {
      await this.videos.takeDown(tx, orgId, fileId);
    }
    await this.audit.record(tx, orgId, {
      actor,
      action: AUDIT_ACTION.GREETING_REMOVED,
      target: { type: AUDIT_TARGET_TYPE.GREETING, id },
      metadata: { performer },
    });
  }

  private record(
    tx: Tx,
    principal: Principal,
    action: AuditAction,
    id: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record(tx, principal.orgId, {
      actor: auditActorFor(principal),
      action,
      target: { type: AUDIT_TARGET_TYPE.GREETING, id },
      metadata,
    });
  }

  private async find(tx: Tx, id: string): Promise<Greeting> {
    const row = oneRow(await selectGreetings(tx).where(eq(eventGreetings.id, id)));
    return this.toGreeting(row);
  }

  private toGreeting({
    file,
    words,
    shownAt,
    linkExpiresAt,
    ...greeting
  }: GreetingWithFile): Greeting {
    const state = stateOf(file, shownAt);
    return {
      ...greeting,
      state,
      linkExpiresAt: state === GREETING_STATE.ASKED ? linkExpiresAt : null,
      video:
        file?.status === MEDIA_FILE_STATUS.READY
          ? this.storage.toShownVideo({ ...file, words })
          : null,
    };
  }
}

const eventColumns = {
  id: events.id,
  seriesId: events.seriesId,
  startsAt: events.startsAt,
  endsAt: events.endsAt,
  stoppedBecause: events.stoppedBecause,
  cancelledAt: events.cancelledAt,
};

const findEvent = async (tx: Tx, id: string) =>
  firstOrNotFound(await tx.select(eventColumns).from(events).where(eq(events.id, id)), 'Event');

const findPerformer = async (tx: Tx, eventId: string, performerId: string): Promise<string> => {
  const [person] = await tx
    .select({ name: eventPeople.name })
    .from(eventPeople)
    .where(
      and(
        eq(eventPeople.eventId, eventId),
        eq(eventPeople.id, performerId),
        eq(eventPeople.kind, PERSON_KIND.PERFORMER),
      ),
    );
  if (!person) {
    throw new DomainError(
      GREETING_ERROR.NOT_ON_STAGE,
      'This performer is not on the event. Add them under "On stage" first.',
    );
  }
  return person.name;
};

const assertRoomForGreeting = async (tx: Tx, eventId: string): Promise<void> => {
  const greetings = await tx.$count(eventGreetings, eq(eventGreetings.eventId, eventId));
  if (greetings >= MAX_GREETINGS) {
    throw new DomainError(
      GREETING_ERROR.TOO_MANY,
      `An event can have ${MAX_GREETINGS} greetings and open links. Take one away first.`,
    );
  }
};

/** So that of a performer who sends and an organizer who takes back, one waits for the other. One that is deleted meanwhile is not among them. */
const lockGreetings = (tx: Tx, where: SQL | undefined) => {
  const { id, eventId, fileId, shownAt } = eventGreetings;
  return tx
    .select({ id, performer: eventPeople.name, eventId, fileId, shownAt })
    .from(eventGreetings)
    .innerJoin(eventPeople, isGreetingOfPerson)
    .where(where)
    .orderBy(asc(id))
    .for('update', { of: eventGreetings });
};

type LockedGreeting = Awaited<ReturnType<typeof lockGreetings>>[number];

const lockGreeting = async (tx: Tx, id: string): Promise<LockedGreeting> =>
  firstOrNotFound(await lockGreetings(tx, eq(eventGreetings.id, id)), 'Greeting');

type GreetingWithFile = Awaited<ReturnType<typeof selectGreetings>>[number];
const selectGreetings = (tx: Tx) =>
  tx
    .select({
      id: eventGreetings.id,
      performerId: eventGreetings.personId,
      performer: eventPeople.name,
      words: eventGreetings.words,
      shownAt: eventGreetings.shownAt,
      onAllDates: eventGreetings.onAllDates,
      linkExpiresAt: eventGreetings.linkExpiresAt,
      createdAt: eventGreetings.createdAt,
      file: { ...videoFile, status: mediaFiles.status, problem: mediaFiles.problem },
    })
    .from(eventGreetings)
    .innerJoin(eventPeople, isGreetingOfPerson)
    .leftJoin(mediaFiles, eq(mediaFiles.id, eventGreetings.fileId))
    .$dynamic();

const stateOf = (file: GreetingWithFile['file'], shownAt: Date | null): GreetingState => {
  // Without a file, or after one that was refused, the link still waits
  if (file === null) {
    return GREETING_STATE.ASKED;
  }
  switch (file.status) {
    case MEDIA_FILE_STATUS.WAITING:
    case MEDIA_FILE_STATUS.REMOVED:
      return GREETING_STATE.ASKED;
    case MEDIA_FILE_STATUS.REFUSED:
      return isLinkUsedUp(file) ? GREETING_STATE.REFUSED : GREETING_STATE.ASKED;
    case MEDIA_FILE_STATUS.CHECKING:
      return GREETING_STATE.PREPARING;
    case MEDIA_FILE_STATUS.READY:
      return shownAt === null ? GREETING_STATE.ARRIVED : GREETING_STATE.SHOWN;
  }
};
