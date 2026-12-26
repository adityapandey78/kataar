import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { MEDIA_KIND, MINUTE_MS } from '@kataar/shared';
import { eventPeople, events } from '@/common/db/schema/index.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Tx } from '@/common/types/db.js';
import { drawPicture } from '@/worker/helpers/draw-picture.js';
import { FileQueue } from '@/worker/services/file-queue.js';
import type { Checked } from '@/worker/types/services.js';

/** Draws the pictures that arrived anew. */
@Injectable()
export class PictureChecker {
  constructor(
    private readonly files: FileQueue,
    private readonly storage: MediaStorage,
  ) {}

  run(signal: AbortSignal): Promise<void> {
    return this.files.run(signal, {
      kind: MEDIA_KIND.PICTURE,
      leaseMs: 5 * MINUTE_MS,
      check: (id, folder) => this.check(id, folder),
      isUsed,
    });
  }

  private async check(id: string, folder: string): Promise<Checked> {
    const bytes = await this.storage.readUpload(id);
    if (!bytes) {
      return { problem: 'missing' };
    }
    const drawn = await drawPicture(bytes);
    if (drawn.problem !== null) {
      return drawn;
    }
    for (const { name, type, body } of drawn.files) {
      await this.storage.publish(folder, name, type, body);
    }
    return { problem: null, width: drawn.width, height: drawn.height };
  }
}

const isUsed = async (tx: Tx, id: string): Promise<boolean> => {
  const [user] = await tx
    .select({ id: events.id })
    .from(events)
    .where(eq(events.posterId, id))
    .unionAll(
      tx.select({ id: eventPeople.eventId }).from(eventPeople).where(eq(eventPeople.pictureId, id)),
    )
    .limit(1);
  return user !== undefined;
};
