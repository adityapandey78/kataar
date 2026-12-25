import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq, lte, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { MEDIA_FILE_STATUS, MEDIA_KIND, type MediaKind } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { UNUSED_FILE_MS } from '@/common/constants/media.js';
import { DB, type Db, type Tx } from '@/common/db/db.js';
import { mediaFiles, mediaQueue, videoQueue } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import { retryDelayMs } from '@/worker/domain/retry.js';
import { pause, untilStopped } from '@/worker/helpers/until-stopped.js';

const IDLE_MS = 500;
/** Also ends a file that stops the worker each time it is opened. */
const MAX_TRIES = 8;
/** Until somebody else may be there who can check it. */
const ELSEWHERE_MS = 60_000;

/** Two tables with the same columns, one for each kind. */
type Queue = typeof mediaQueue;
const QUEUES: Readonly<Record<MediaKind, Queue>> = {
  [MEDIA_KIND.PICTURE]: mediaQueue,
  [MEDIA_KIND.VIDEO]: videoQueue as unknown as Queue,
};
type Queued = Queue['$inferSelect'];
type Problem = NonNullable<(typeof mediaFiles.$inferSelect)['problem']>;
/** Why it is refused, or what the event's page has to know of it. */
export type Checked =
  { problem: Problem } | { problem: null; width: number; height: number; seconds?: number };

/** What there is to do for one kind of file. */
export interface FileWork {
  kind: MediaKind;
  /** Longer than one takes. A worker that dies with one in hand leaves it to the next one after this. */
  leaseMs: number;
  /** Looks at a file that arrived, and publishes what comes of it in this folder. Null: not on this machine, which only deletes. */
  check: ((id: string, folder: string) => Promise<Checked>) | null;
  /** Whether something shows it. */
  isUsed(tx: Tx, id: string): Promise<boolean>;
}

/**
 * Checks the files that arrived, one after another, and deletes those that nobody uses. Of the organizations that wait, the one
 * that was served longest ago is next, so nobody waits behind all that somebody else sent.
 * ponytail: it looks at everything that is due to find the next. Keep the turns in a table of their own if that is ever thousands.
 */
@Injectable()
export class FileQueue {
  private readonly logger = new Logger('FileQueue');

  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(DB) private readonly db: Db,
    private readonly tenantDb: TenantDb,
    private readonly storage: MediaStorage,
  ) {}

  async run(signal: AbortSignal, work: FileWork): Promise<void> {
    if (!this.storage.isOn) {
      return;
    }
    await untilStopped(signal, this.logger, async () => {
      const queued = await this.claim(work);
      if (queued) {
        await this.handle(queued, work, signal);
      } else {
        await pause(IDLE_MS, signal);
      }
    });
  }

  /** Takes what is due by making it due later, so that no other worker gets it. */
  private async claim({ kind, leaseMs }: FileWork): Promise<Queued | undefined> {
    const queue = QUEUES[kind];
    const now = this.clock.now();
    const before = alias(queue, 'before');
    const lastServed = this.db
      .select({ at: before.takenAt })
      .from(before)
      .where(and(eq(before.orgId, queue.orgId), sql`${before.takenAt} is not null`))
      .orderBy(desc(before.takenAt))
      .limit(1);
    const due = this.db
      .select({ id: queue.fileId })
      .from(queue)
      .where(lte(queue.dueAt, now))
      .orderBy(sql`(${lastServed}) asc nulls first`, asc(queue.dueAt))
      .limit(1)
      .for('update', { skipLocked: true });
    const [queued] = await this.db
      .update(queue)
      .set({ dueAt: this.later(leaseMs), tries: sql`${queue.tries} + 1`, takenAt: now })
      // Not `in`: with that, Postgres may look for the one that is due again and again, and take them all
      .where(eq(queue.fileId, due))
      .returning();
    return queued;
  }

  private async handle(queued: Queued, work: FileWork, signal: AbortSignal): Promise<void> {
    const { fileId, orgId, tries } = queued;
    try {
      const [file] = await this.tenantDb.withTenant(orgId, (tx) =>
        tx
          .select({ status: mediaFiles.status, publishedAs: mediaFiles.publishedAs })
          .from(mediaFiles)
          .where(eq(mediaFiles.id, fileId)),
      );
      if (file?.status !== MEDIA_FILE_STATUS.CHECKING) {
        await this.sweep(queued, work);
      } else if (work.check === null) {
        await this.giveBack(queued, work, ELSEWHERE_MS);
      } else {
        await this.finish(
          queued,
          work,
          tries > MAX_TRIES
            ? { problem: 'failed' }
            : await work.check(fileId, file.publishedAs ?? fileId),
        );
      }
    } catch (error) {
      this.logger.error(
        `The ${work.kind} ${fileId} is looked at again later: ${describeError(error)}`,
      );
      // Stopped in the middle of it, which is no fault of the file: the next worker begins at once
      if (signal.aborted) {
        await this.giveBack(queued, work, 0);
      } else {
        await this.db
          .update(QUEUES[work.kind])
          .set({ dueAt: this.later(retryDelayMs(tries)) })
          .where(stillOurs(queued, work));
      }
    }
  }

  /** To whoever takes it after this long, as if this worker had never had it. */
  private async giveBack(queued: Queued, work: FileWork, afterMs: number): Promise<void> {
    await this.db
      .update(QUEUES[work.kind])
      .set({ dueAt: this.later(afterMs), tries: queued.tries - 1 })
      .where(stillOurs(queued, work));
  }

  private async finish(
    { fileId, orgId }: Queued,
    { kind }: FileWork,
    checked: Checked,
  ): Promise<void> {
    const { problem, ...made } = checked;
    const queue = QUEUES[kind];
    await this.tenantDb.withTenant(orgId, async (tx) => {
      const [finished] = await tx
        .update(mediaFiles)
        .set(
          problem === null
            ? { status: MEDIA_FILE_STATUS.READY, ...made }
            : { status: MEDIA_FILE_STATUS.REFUSED, problem },
        )
        .where(and(eq(mediaFiles.id, fileId), eq(mediaFiles.status, MEDIA_FILE_STATUS.CHECKING)))
        .returning({ id: mediaFiles.id });
      // Somebody took it away meanwhile, and it is deleted when they said
      if (finished) {
        await tx
          .update(queue)
          .set({ dueAt: this.later(UNUSED_FILE_MS), tries: 0 })
          .where(eq(queue.fileId, fileId));
      }
    });
    // Nobody needs the original any more, and it may say where it was taken. If this fails, the sweep takes it with it
    await this.storage
      .removeUpload(fileId)
      .catch((error: unknown) =>
        this.logger.warn(`The original of ${fileId} is deleted later: ${describeError(error)}`),
      );
  }

  /** Deletes a file that nobody uses. One that is used leaves the queue until whoever names it lets go of it. */
  private async sweep(queued: Queued, work: FileWork): Promise<void> {
    const { fileId, orgId } = queued;
    const { kind, isUsed } = work;
    const found = await this.tenantDb.withTenant(orgId, async (tx) => {
      // From here on nobody can take it
      const [file] = await tx
        .select({ status: mediaFiles.status, publishedAs: mediaFiles.publishedAs })
        .from(mediaFiles)
        .where(eq(mediaFiles.id, fileId))
        .for('update');
      // It arrived a moment ago, and with that it is due again
      if (!file || file.status === MEDIA_FILE_STATUS.CHECKING) {
        return null;
      }
      const isNamed = await isUsed(tx, fileId);
      // What was taken down goes, whoever still names it
      const isShown = isNamed && file.status !== MEDIA_FILE_STATUS.REMOVED;
      if (!isShown) {
        await tx
          .update(mediaFiles)
          .set({ status: MEDIA_FILE_STATUS.REMOVED, problem: null })
          .where(eq(mediaFiles.id, fileId));
      }
      return { isNamed, isShown, folder: file.publishedAs ?? fileId };
    });
    if (!found) {
      return;
    }
    await this.storage.removeUpload(fileId);
    if (!found.isShown) {
      await this.storage.removePublished(kind, found.folder);
    }
    // What is named keeps its row, and its place in the queue goes with the row of any other
    if (found.isNamed) {
      await this.db.delete(QUEUES[kind]).where(stillOurs(queued, work));
    } else {
      await this.tenantDb.withTenant(orgId, (tx) =>
        tx.delete(mediaFiles).where(eq(mediaFiles.id, fileId)),
      );
    }
  }

  private later(ms: number): Date {
    return new Date(this.clock.now().getTime() + ms);
  }
}

/** Not once somebody else took it, or the API asked for it at another time: that is what counts then. */
const stillOurs = ({ fileId, dueAt }: Queued, { kind }: FileWork) =>
  and(eq(QUEUES[kind].fileId, fileId), eq(QUEUES[kind].dueAt, dueAt));
