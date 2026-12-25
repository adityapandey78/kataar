import { randomUUID } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { addMilliseconds, addSeconds, subMilliseconds } from 'date-fns';
import { and, eq, gt, notInArray, or } from 'drizzle-orm';
import {
  HOUR_MS,
  MEDIA_ERROR,
  MEDIA_FILE_STATUS,
  MEDIA_KIND,
  type MediaKind,
  UPLOAD_SECONDS,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import {
  MAX_CHECKING_PER_ORGANIZATION,
  MAX_CHECKING_VIDEOS,
  MAX_FILES_PER_ORGANIZATION,
  MAX_VIDEOS_PER_ORGANIZATION,
  UNSENT_VIDEO_MS,
  UNUSED_FILE_MS,
} from '@/common/constants/media.js';
import { oneRow } from '@/common/db/db.js';
import { lockUntilCommit } from '@/common/db/lock-until-commit.js';
import { mediaFiles, mediaQueue, videoQueue } from '@/common/db/schema/index.js';
import { DomainError } from '@/common/errors/domain-error.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { MediaRow, FileRules } from '@/modules/media/types/services.js';

/** Pages drawn a moment ago still show the file that was replaced. */
const STILL_SHOWN_MS = HOUR_MS;

const RULES: Readonly<Record<MediaKind, FileRules>> = {
  [MEDIA_KIND.PICTURE]: {
    maxFiles: MAX_FILES_PER_ORGANIZATION,
    maxChecking: MAX_CHECKING_PER_ORGANIZATION,
    unsentMs: UNUSED_FILE_MS,
    messages: {
      notFound: 'Picture not found',
      tooMany: `An organization can keep ${MAX_FILES_PER_ORGANIZATION} pictures. Take some off events that are over, and there is room again within a day.`,
      stillChecking: 'We are still checking your last pictures. Send this one again in a minute.',
      notReady: 'This picture cannot be used, because it is still being checked or was refused.',
    },
  },
  [MEDIA_KIND.VIDEO]: {
    maxFiles: MAX_VIDEOS_PER_ORGANIZATION,
    maxChecking: MAX_CHECKING_VIDEOS,
    unsentMs: UNSENT_VIDEO_MS,
    messages: {
      notFound: 'Video not found',
      tooMany: `An organization can keep ${MAX_VIDEOS_PER_ORGANIZATION} videos. Take some off events that are over, and there is room again within a day.`,
      stillChecking: 'We are still preparing your last videos. Send this one again in a minute.',
      notReady: 'This video cannot be used, because it is still being prepared or was refused.',
    },
  },
};

/** What pictures and videos have in common from the first word about a file until nobody uses it. Whoever calls has checked who asks. */
@Injectable()
export class FilesService {
  constructor(
    private readonly storage: MediaStorage,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** A place for one file, empty until the file is sent. */
  async reserve(tx: Tx, orgId: string, kind: MediaKind): Promise<string> {
    await lockUntilCommit(tx, orgId);
    const { maxFiles, unsentMs, messages } = RULES[kind];
    const now = this.clock.now();
    // What never came or was refused is no file any more, but a greeting can go on naming it
    const isFile = or(
      notInArray(mediaFiles.status, [MEDIA_FILE_STATUS.REFUSED, MEDIA_FILE_STATUS.WAITING]),
      and(
        eq(mediaFiles.status, MEDIA_FILE_STATUS.WAITING),
        gt(mediaFiles.createdAt, subMilliseconds(now, unsentMs)),
      ),
    );
    const files = await tx.$count(mediaFiles, and(eq(mediaFiles.kind, kind), isFile));
    if (files >= maxFiles) {
      throw new DomainError(MEDIA_ERROR.TOO_MANY, messages.tooMany);
    }
    const publishedAs = kind === MEDIA_KIND.VIDEO ? randomUUID() : null;
    const { id } = oneRow(
      await tx
        .insert(mediaFiles)
        .values({ orgId, kind, publishedAs, createdAt: now })
        .returning({ id: mediaFiles.id }),
    );
    await this.scheduleCheck(tx, orgId, kind, id, unsentMs);
    return id;
  }

  /** The address to send it to. */
  async createUpload(
    kind: MediaKind,
    id: string,
    type: string,
    bytes: number,
  ): Promise<{ url: string; headers: Record<string, string>; expiresAt: Date }> {
    const upload = await this.storage.uploadAddress(kind, id, type, bytes);
    return {
      ...upload,
      expiresAt: addSeconds(this.clock.now(), UPLOAD_SECONDS[kind]),
    };
  }

  /** The file is there, so the worker can check it. Said twice, it is checked once. */
  async markArrived(tx: Tx, orgId: string, kind: MediaKind, id: string): Promise<MediaRow> {
    await lockUntilCommit(tx, orgId);
    const [arrived] = await tx
      .update(mediaFiles)
      .set({ status: MEDIA_FILE_STATUS.CHECKING })
      .where(
        and(
          eq(mediaFiles.id, id),
          eq(mediaFiles.kind, kind),
          eq(mediaFiles.status, MEDIA_FILE_STATUS.WAITING),
        ),
      )
      .returning({ id: mediaFiles.id });
    if (arrived) {
      await assertNotTooManyChecking(tx, kind);
      await this.scheduleCheck(tx, orgId, kind, id, 0);
    }
    return this.find(tx, kind, id);
  }

  async find(tx: Tx, kind: MediaKind, id: string): Promise<MediaRow> {
    const [file] = await tx
      .select()
      .from(mediaFiles)
      .where(and(eq(mediaFiles.id, id), eq(mediaFiles.kind, kind)));
    if (!file || file.status === MEDIA_FILE_STATUS.REMOVED) {
      throw new NotFoundException(RULES[kind].messages.notFound);
    }
    return file;
  }

  /** For somebody who is about to show it. Holds the file until the end of the transaction, so that the worker does not delete it meanwhile. */
  async takeReady(tx: Tx, kind: MediaKind, id: string): Promise<MediaRow> {
    await tx
      .select({ id: mediaFiles.id })
      .from(mediaFiles)
      .where(eq(mediaFiles.id, id))
      .for('key share');
    const file = await this.find(tx, kind, id);
    if (file.status !== MEDIA_FILE_STATUS.READY) {
      throw new DomainError(MEDIA_ERROR.NOT_READY, RULES[kind].messages.notReady);
    }
    return file;
  }

  /** Somebody no longer shows it. The worker deletes it in a while, unless something else does. */
  async letGo(tx: Tx, orgId: string, kind: MediaKind, id: string): Promise<void> {
    // The worker locks it too before it looks who uses it
    await tx
      .select({ id: mediaFiles.id })
      .from(mediaFiles)
      .where(eq(mediaFiles.id, id))
      .for('update');
    await this.scheduleCheck(tx, orgId, kind, id, STILL_SHOWN_MS);
  }

  /**
   * For a file that may not be shown at all, or was sent for one use that is over. From now on nobody can take it, and it goes like any
   * other that nobody uses. A worker that has it in hand has finished long before.
   */
  async takeDown(tx: Tx, orgId: string, kind: MediaKind, id: string): Promise<void> {
    await this.letGo(tx, orgId, kind, id);
    await tx
      .update(mediaFiles)
      .set({ status: MEDIA_FILE_STATUS.REMOVED, problem: null })
      .where(eq(mediaFiles.id, id));
  }

  /** Tells the worker to look at it after this long. */
  private async scheduleCheck(
    tx: Tx,
    orgId: string,
    kind: MediaKind,
    fileId: string,
    afterMs: number,
  ): Promise<void> {
    const due = { dueAt: addMilliseconds(this.clock.now(), afterMs), tries: 0 };
    const row = { fileId, orgId, ...due };
    switch (kind) {
      case MEDIA_KIND.PICTURE:
        await tx
          .insert(mediaQueue)
          .values(row)
          .onConflictDoUpdate({ target: mediaQueue.fileId, set: due });
        return;
      case MEDIA_KIND.VIDEO:
        await tx
          .insert(videoQueue)
          .values(row)
          .onConflictDoUpdate({ target: videoQueue.fileId, set: due });
    }
  }
}

const assertNotTooManyChecking = async (tx: Tx, kind: MediaKind): Promise<void> => {
  const { maxChecking, messages } = RULES[kind];
  const checking = await tx.$count(
    mediaFiles,
    and(eq(mediaFiles.kind, kind), eq(mediaFiles.status, MEDIA_FILE_STATUS.CHECKING)),
  );
  if (checking > maxChecking) {
    throw new DomainError(MEDIA_ERROR.STILL_CHECKING, messages.stillChecking);
  }
};
