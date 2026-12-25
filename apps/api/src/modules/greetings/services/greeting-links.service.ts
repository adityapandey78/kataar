import { normalizeIP } from '@better-auth/core/utils/ip';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import {
  AUDIT_ACTION,
  AUDIT_ACTOR_TYPE,
  AUDIT_TARGET_TYPE,
  GREETING_ERROR,
  type GreetingInvitation,
  HOUR_SECONDS,
  MEDIA_FILE_STATUS,
  type NewVideo,
  type VideoFile,
} from '@kataar/shared';
import { AuditService } from '@/common/audit/audit.service.js';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK } from '@/common/clock/clock.js';
import {
  eventGreetings,
  eventPeople,
  events,
  organization,
  venues,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import { assertNotTooOften } from '@/common/http/rate-limit.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import { ENV, type Env } from '@/config/env.js';
import {
  assertLinkWorks,
  assertTakesGreetings,
  hashToken,
  readOrgId,
  isLinkUsedUp,
} from '@/modules/greetings/domain/greeting-link.js';
import type { GreetingRow } from '@/modules/greetings/types/services.js';
import type { NewVideoDto } from '@/modules/media/dto/new-video.dto.js';
import { VideosService } from '@/modules/media/services/videos.service.js';

/** From one address, through whatever links. A band in one house sends a handful. */
const MAX_VIDEOS_PER_HOUR = 20;

/** What a performer does without an account: whoever has the link may send one video, and see nothing but what it is for. */
@Injectable()
export class GreetingLinksService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    private readonly videos: VideosService,
    @Inject(VALKEY) private readonly valkey: Redis,
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** For whom, by whom, and how far the last file is. Once a video has come through it, that is all the link is good for. */
  open(token: string): Promise<GreetingInvitation> {
    return this.withGreeting(token, async (tx, { greeting, performer, event }) => {
      const file = await this.findLastFile(tx, greeting.fileId);
      if (!isLinkUsedUp(file)) {
        assertLinkWorks(greeting, event, this.clock.now());
      }
      const { name, startsAt, timezone, venue, organizer } = event;
      return {
        performer,
        event: { name, startsAt, timezone, venue },
        organizer,
        support: this.env.SUPPORT_EMAIL,
        expiresAt: greeting.linkExpiresAt,
        file: file && { status: file.status, problem: file.problem },
      };
    });
  }

  /** The address to send the video to. Asked again, it is for another file, and only the last one counts. */
  async requestUpload(token: string, input: NewVideoDto, address: string): Promise<NewVideo> {
    // Before anything is counted: many phones share one address, and whoever has no link could use up what a performer has
    await this.open(token);
    await assertNotTooOften(this.valkey, this.env, {
      key: `greeting:${normalizeIP(address)}`,
      limit: MAX_VIDEOS_PER_HOUR,
      windowSeconds: HOUR_SECONDS,
      message: 'You have sent many videos in a short time. Try again in an hour.',
    });
    await this.videos.assertOn();
    const videoId = await this.withGreeting(token, async (tx, { greeting, event }) => {
      assertNotUsed(await this.findLastFile(tx, greeting.fileId));
      assertLinkWorks(greeting, event, this.clock.now());
      const fileId = await this.videos.reserve(tx, greeting.orgId);
      await tx
        .update(eventGreetings)
        .set({ fileId, tries: greeting.tries + 1 })
        .where(eq(eventGreetings.id, greeting.id));
      if (greeting.fileId !== null) {
        await this.videos.takeDown(tx, greeting.orgId, greeting.fileId);
      }
      return fileId;
    });
    return this.videos.createUpload(videoId, input);
  }

  /** It is there, and with that the link is used up, unless the worker refuses the file. Said twice, it is said once. */
  confirmSent(token: string, fileId: string): Promise<VideoFile> {
    return this.withGreeting(token, async (tx, { greeting, performer, event }) => {
      if (greeting.fileId !== fileId) {
        throw new ConflictError(
          GREETING_ERROR.OTHER_FILE,
          'Another video was sent through this link after this one.',
        );
      }
      const before = await this.videos.find(tx, fileId);
      if (before.status !== MEDIA_FILE_STATUS.WAITING) {
        return withoutVideo(before);
      }
      // Its link may have run out while the file was on its way
      assertTakesGreetings(event, this.clock.now());
      const file = await this.videos.markArrived(tx, greeting.orgId, fileId);
      await this.audit.record(tx, greeting.orgId, {
        actor: { type: AUDIT_ACTOR_TYPE.SYSTEM },
        action: AUDIT_ACTION.GREETING_ARRIVED,
        target: { type: AUDIT_TARGET_TYPE.GREETING, id: greeting.id },
        metadata: { performer },
      });
      return withoutVideo(file);
    });
  }

  private async findLastFile(tx: Tx, id: string | null): Promise<VideoFile | null> {
    return id === null ? null : this.videos.find(tx, id);
  }

  /** Runs `use` as the organization the link belongs to, and one at a time for one link. */
  private async withGreeting<T>(
    token: string,
    use: (tx: Tx, context: LinkContext) => Promise<T>,
  ): Promise<T> {
    const orgId = readOrgId(token);
    if (!orgId) {
      throw new NotFoundException(NO_LINK);
    }
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const [greeting] = await tx
        .select()
        .from(eventGreetings)
        .where(eq(eventGreetings.tokenHash, hashToken(token)))
        .for('update');
      if (!greeting) {
        throw new NotFoundException(NO_LINK);
      }
      return use(tx, { greeting, ...(await loadLinkedEvent(tx, greeting)) });
    });
  }
}

const NO_LINK = 'This link does not work any more. Ask the organizer for a new one.';

type LinkContext = { greeting: GreetingRow } & Awaited<ReturnType<typeof loadLinkedEvent>>;

const loadLinkedEvent = async (tx: Tx, { eventId, personId }: GreetingRow) => {
  const { name, startsAt, endsAt, stoppedBecause, cancelledAt } = events;
  const [found] = await tx
    .select({
      performer: eventPeople.name,
      event: {
        name,
        startsAt,
        endsAt,
        stoppedBecause,
        cancelledAt,
        venue: venues.name,
        timezone: venues.timezone,
        organizer: organization.name,
      },
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .innerJoin(eventPeople, and(eq(eventPeople.eventId, events.id), eq(eventPeople.id, personId)))
    .where(eq(events.id, eventId));
  if (!found) {
    throw new NotFoundException(NO_LINK);
  }
  return found;
};

const assertNotUsed = (file: VideoFile | null): void => {
  if (isLinkUsedUp(file)) {
    throw new ConflictError(
      GREETING_ERROR.LINK_USED,
      'This link was good for one video, and that has come. Ask the organizer for a new one to send another.',
    );
  }
};

/** The organizer looks at it first, and whoever sent it has it. */
const withoutVideo = (file: VideoFile): VideoFile => ({ ...file, video: null });
