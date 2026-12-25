import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { oneRow } from '@/common/db/db.js';
import { events } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import { PicturesService } from '@/modules/media/services/pictures.service.js';

/** Which picture an event shows. */
@Injectable()
export class PostersService {
  constructor(private readonly pictures: PicturesService) {}

  /** What an event keeps about its picture. */
  async columnsFor(tx: Tx, pictureId: string | null) {
    const picture = pictureId === null ? null : await this.pictures.take(tx, pictureId);
    return {
      posterId: picture?.id ?? null,
      posterWidth: picture?.width ?? null,
      posterHeight: picture?.height ?? null,
    };
  }

  /** Answers the picture it had, from the table: with the storage off an event is read as if it had none. */
  async replace(
    tx: Tx,
    orgId: string,
    eventId: string,
    pictureId: string | null,
  ): Promise<string | null> {
    const { before } = oneRow(
      await tx.select({ before: events.posterId }).from(events).where(eq(events.id, eventId)),
    );
    if (before === pictureId) {
      return before;
    }
    await tx
      .update(events)
      .set(await this.columnsFor(tx, pictureId))
      .where(eq(events.id, eventId));
    if (before) {
      await this.pictures.letGo(tx, orgId, before);
    }
    return before;
  }
}
