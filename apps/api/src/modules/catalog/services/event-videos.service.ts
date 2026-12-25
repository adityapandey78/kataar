import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { AUDIT_ACTION, type EventSetup, MEDIA_ERROR, PERMISSION } from '@kataar/shared';
import { oneRow } from '@/common/db/db.js';
import { eventGreetings, events } from '@/common/db/schema/index.js';
import { DomainError } from '@/common/errors/domain-error.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import type { ChangeVideoDto } from '@/modules/catalog/dto/change-event.dto.js';
import { SetupsService } from '@/modules/catalog/services/setups.service.js';
import type { WhichDates } from '@/modules/catalog/types/services.js';
import { VideosService } from '@/modules/media/services/videos.service.js';

/** Which video an event shows, and what is said in it. Like its poster it can change at any time. */
@Injectable()
export class EventVideosService {
  constructor(
    private readonly setups: SetupsService,
    private readonly videos: VideosService,
  ) {}

  async change(
    principal: Principal,
    eventId: string,
    { videoId, words }: ChangeVideoDto,
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { setup } = await this.setups.changeEventAndSeries(
      principal,
      eventId,
      scope,
      async (tx, { id }) => {
        const videoBefore = await this.replace(tx, principal.orgId, id, videoId, words);
        await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_VIDEO_CHANGED, id, {
          videoId,
          videoBefore,
        });
      },
    );
    return setup;
  }

  /** What an event keeps about its video. */
  async takeColumns(tx: Tx, videoId: string | null, words: string | null) {
    if (videoId !== null) {
      await this.videos.takeReady(tx, videoId);
      // Its performer sent it for one event. And a file with one use is gone everywhere when it is taken down
      if ((await tx.$count(eventGreetings, eq(eventGreetings.fileId, videoId))) > 0) {
        throw new DomainError(
          MEDIA_ERROR.IS_GREETING,
          'This video is the greeting of a performer, so an event cannot use it as its own.',
        );
      }
    }
    return { videoId, videoWords: videoId === null ? null : words };
  }

  /** Answers the video it had, from the table: with the storage off an event is read as if it had none. */
  async replace(
    tx: Tx,
    orgId: string,
    eventId: string,
    videoId: string | null,
    words: string | null,
  ): Promise<string | null> {
    const { videoId: videoBefore } = oneRow(
      await tx.select({ videoId: events.videoId }).from(events).where(eq(events.id, eventId)),
    );
    await tx
      .update(events)
      .set(await this.takeColumns(tx, videoId, words))
      .where(eq(events.id, eventId));
    if (videoBefore !== null && videoBefore !== videoId) {
      await this.videos.letGo(tx, orgId, videoBefore);
    }
    return videoBefore;
  }
}
