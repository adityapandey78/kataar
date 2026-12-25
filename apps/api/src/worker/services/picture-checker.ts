import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, lte, sql } from 'drizzle-orm';
import type { PictureProblem } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { UNUSED_FILE_MS } from '@/common/constants/media.js';
import { DB, type Db } from '@/common/db/db.js';
import { eventPeople, events, mediaFiles, mediaQueue } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import { retryDelayMs } from '@/worker/domain/retry.js';
import { drawPicture } from '@/worker/helpers/draw-picture.js';
import { pause, untilStopped } from '@/worker/helpers/until-stopped.js';

const IDLE_MS = 500;
/** Longer than a picture takes. A worker that dies with one in hand leaves it to the next one after this. */
const LEASE_MS = 5 * 60 * 1000;
/** Also ends a picture that stops the worker each time it is opened. */
const MAX_TRIES = 8;

type Queued = typeof mediaQueue.$inferSelect;
type Checked = { problem: PictureProblem } | { problem: null; width: number; height: number };

/**
 * Checks the pictures that arrived, one after another, and deletes those that nobody uses.
 * ponytail: one queue for everybody, the oldest first. An organizer has ten in it at most (`PicturesService.sent`); take turns between organizers if checking ever takes a minute.
 */
@Injectable()
export class PictureChecker {
  private readonly logger = new Logger('PictureChecker');

  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(DB) private readonly db: Db,
    private readonly tenantDb: TenantDb,
    private readonly storage: MediaStorage,
  ) {}

  async run(signal: AbortSignal): Promise<void> {
    if (!this.storage.isOn) return;
    await untilStopped(signal, this.logger, async () => {
      const queued = await this.claim();
      if (queued) await this.handle(queued);
      else await pause(IDLE_MS, signal);
    });
  }

  /** Takes what is due by making it due later, so that no other worker gets it. */
  private async claim(): Promise<Queued | undefined> {
    const now = this.clock.now();
    const due = this.db.select({ id: mediaQueue.fileId }).from(mediaQueue).where(lte(mediaQueue.dueAt, now)).orderBy(asc(mediaQueue.dueAt)).limit(1).for('update', { skipLocked: true });
    const [queued] = await this.db
      .update(mediaQueue)
      .set({ dueAt: this.later(LEASE_MS), tries: sql`${mediaQueue.tries} + 1` })
      // Not `in`: with that, Postgres may look for the one that is due again and again, and take them all
      .where(eq(mediaQueue.fileId, due))
      .returning();
    return queued;
  }

  private async handle(queued: Queued): Promise<void> {
    const { fileId, orgId, tries } = queued;
    try {
      const [file] = await this.tenantDb.withTenant(orgId, (tx) => tx.select({ status: mediaFiles.status }).from(mediaFiles).where(eq(mediaFiles.id, fileId)));
      if (file?.status === 'checking') await this.finish(queued, tries > MAX_TRIES ? { problem: 'failed' } : await this.check(fileId));
      else await this.sweep(queued);
    } catch (error) {
      this.logger.error(`Picture ${fileId} is looked at again later: ${describeError(error)}`);
      await this.db.update(mediaQueue).set({ dueAt: this.later(retryDelayMs(tries)) }).where(eq(mediaQueue.fileId, fileId));
    }
  }

  private async check(id: string): Promise<Checked> {
    const bytes = await this.storage.readUpload(id);
    if (!bytes) return { problem: 'missing' };
    const drawn = await drawPicture(bytes);
    if (drawn.problem !== null) return drawn;
    for (const { name, type, body } of drawn.files) await this.storage.publish(id, name, type, body);
    return drawn;
  }

  private async finish({ fileId, orgId }: Queued, checked: Checked): Promise<void> {
    const result = checked.problem === null ? { status: 'ready' as const, width: checked.width, height: checked.height } : { status: 'refused' as const, problem: checked.problem };
    await this.tenantDb.withTenant(orgId, async (tx) => {
      await tx.update(mediaFiles).set(result).where(and(eq(mediaFiles.id, fileId), eq(mediaFiles.status, 'checking')));
      await tx.update(mediaQueue).set({ dueAt: this.later(UNUSED_FILE_MS), tries: 0 }).where(eq(mediaQueue.fileId, fileId));
    });
    // Nobody needs the original any more, and it may say where a photo was taken. If this fails, the sweep takes it with it
    await this.storage.removeUpload(fileId).catch((error: unknown) => this.logger.warn(`The original of ${fileId} is deleted later: ${describeError(error)}`));
  }

  /** Deletes a picture that nobody uses. One that is used leaves the queue until its event lets go of it. */
  private async sweep({ fileId, orgId }: Queued): Promise<void> {
    await this.storage.removeUpload(fileId);
    const isUsed = await this.tenantDb.withTenant(orgId, async (tx) => {
      // From here on no event can take it
      await tx.select({ id: mediaFiles.id }).from(mediaFiles).where(eq(mediaFiles.id, fileId)).for('update');
      const [user] = await tx
        .select({ id: events.id })
        .from(events)
        .where(eq(events.posterId, fileId))
        .unionAll(tx.select({ id: eventPeople.eventId }).from(eventPeople).where(eq(eventPeople.pictureId, fileId)))
        .limit(1);
      if (user) await tx.delete(mediaQueue).where(eq(mediaQueue.fileId, fileId));
      else await tx.update(mediaFiles).set({ status: 'removed', problem: null }).where(eq(mediaFiles.id, fileId));
      return user !== undefined;
    });
    if (isUsed) return;
    await this.storage.removePublished(fileId);
    // And its place in the queue with it
    await this.tenantDb.withTenant(orgId, (tx) => tx.delete(mediaFiles).where(eq(mediaFiles.id, fileId)));
  }

  private later(ms: number): Date {
    return new Date(this.clock.now().getTime() + ms);
  }
}
