import { randomUUID } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, gt, notInArray, or } from 'drizzle-orm';
import { type MediaKind, UPLOAD_SECONDS } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import {
  MAX_CHECKING_PER_ORGANIZATION,
  MAX_CHECKING_VIDEOS,
  MAX_FILES_PER_ORGANIZATION,
  MAX_VIDEOS_PER_ORGANIZATION,
  UNSENT_VIDEO_MS,
  UNUSED_FILE_MS,
} from '@/common/constants/media.js';
import { oneRow, type Tx } from '@/common/db/db.js';
import { mediaFiles, mediaQueue, videoQueue } from '@/common/db/schema/index.js';
import { oneAtATime } from '@/common/db/one-at-a-time.js';
import { DomainError } from '@/common/errors/domain-error.js';
import { MediaStorage } from '@/common/storage/media-storage.js';

/** Pages drawn a moment ago still show the file that was replaced. */
const STILL_SHOWN_MS = 60 * 60 * 1000;

interface Rules {
  /** Of this kind, in one organization. */
  most: number;
  /** Of them, at the same time in front of the worker. */
  checking: number;
  /** A place that no file was sent to is empty again after this. */
  unsentMs: number;
  notFound: string;
  tooMany: string;
  stillChecking: string;
  notReady: string;
}

const RULES: Readonly<Record<MediaKind, Rules>> = {
  picture: {
    most: MAX_FILES_PER_ORGANIZATION,
    checking: MAX_CHECKING_PER_ORGANIZATION,
    unsentMs: UNUSED_FILE_MS,
    notFound: 'Picture not found',
    tooMany: `An organization can keep ${MAX_FILES_PER_ORGANIZATION} pictures. Take some off events that are over, and there is room again within a day.`,
    stillChecking: 'We are still checking your last pictures. Send this one again in a minute.',
    notReady: 'This picture cannot be used, because it is still being checked or was refused.',
  },
  video: {
    most: MAX_VIDEOS_PER_ORGANIZATION,
    checking: MAX_CHECKING_VIDEOS,
    unsentMs: UNSENT_VIDEO_MS,
    notFound: 'Video not found',
    tooMany: `An organization can keep ${MAX_VIDEOS_PER_ORGANIZATION} videos. Take some off events that are over, and there is room again within a day.`,
    stillChecking: 'We are still preparing your last videos. Send this one again in a minute.',
    notReady: 'This video cannot be used, because it is still being prepared or was refused.',
  },
};

export type MediaRow = typeof mediaFiles.$inferSelect;

/** What pictures and videos have in common from the first word about a file until nobody uses it. Whoever calls has checked who asks. */
@Injectable()
export class FilesService {
  constructor(
    private readonly storage: MediaStorage,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** A place for one file. */
  async place(tx: Tx, orgId: string, kind: MediaKind): Promise<string> {
    await oneAtATime(tx, orgId);
    const { most, tooMany, unsentMs } = RULES[kind];
    const now = this.clock.now();
    // What never came or was refused is no file any more, but a greeting can go on naming it
    const isFile = or(
      notInArray(mediaFiles.status, ['refused', 'waiting']),
      and(
        eq(mediaFiles.status, 'waiting'),
        gt(mediaFiles.createdAt, new Date(now.getTime() - unsentMs)),
      ),
    );
    if ((await tx.$count(mediaFiles, and(eq(mediaFiles.kind, kind), isFile))) >= most) {
      throw new DomainError('media.too_many', tooMany);
    }
    const publishedAs = kind === 'video' ? randomUUID() : null;
    const { id } = oneRow(
      await tx
        .insert(mediaFiles)
        .values({ orgId, kind, publishedAs, createdAt: now })
        .returning({ id: mediaFiles.id }),
    );
    await this.look(tx, orgId, kind, id, unsentMs);
    return id;
  }

  /** The address to send it to. */
  async upload(
    kind: MediaKind,
    id: string,
    type: string,
    bytes: number,
  ): Promise<{ url: string; headers: Record<string, string>; expiresAt: Date }> {
    const upload = await this.storage.uploadAddress(kind, id, type, bytes);
    return {
      ...upload,
      expiresAt: new Date(this.clock.now().getTime() + UPLOAD_SECONDS[kind] * 1000),
    };
  }

  /** The file is there, so the worker can check it. Said twice, it is checked once. */
  async arrived(tx: Tx, orgId: string, kind: MediaKind, id: string): Promise<MediaRow> {
    await oneAtATime(tx, orgId);
    const isThis = and(eq(mediaFiles.id, id), eq(mediaFiles.kind, kind));
    const [arrived] = await tx
      .update(mediaFiles)
      .set({ status: 'checking' })
      .where(and(isThis, eq(mediaFiles.status, 'waiting')))
      .returning({ id: mediaFiles.id });
    if (arrived) {
      const { checking, stillChecking } = RULES[kind];
      if (
        (await tx.$count(
          mediaFiles,
          and(eq(mediaFiles.kind, kind), eq(mediaFiles.status, 'checking')),
        )) > checking
      ) {
        throw new DomainError('media.still_checking', stillChecking);
      }
      await this.look(tx, orgId, kind, id, 0);
    }
    return this.find(tx, kind, id);
  }

  async find(tx: Tx, kind: MediaKind, id: string): Promise<MediaRow> {
    const [file] = await tx
      .select()
      .from(mediaFiles)
      .where(and(eq(mediaFiles.id, id), eq(mediaFiles.kind, kind)));
    if (!file || file.status === 'removed') {
      throw new NotFoundException(RULES[kind].notFound);
    }
    return file;
  }

  /** For somebody who is about to show it. Holds the file until the end of the transaction, so that the worker does not delete it meanwhile. */
  async take(tx: Tx, kind: MediaKind, id: string): Promise<MediaRow> {
    await tx
      .select({ id: mediaFiles.id })
      .from(mediaFiles)
      .where(eq(mediaFiles.id, id))
      .for('key share');
    const file = await this.find(tx, kind, id);
    if (file.status !== 'ready') {
      throw new DomainError('media.not_ready', RULES[kind].notReady);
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
    await this.look(tx, orgId, kind, id, STILL_SHOWN_MS);
  }

  /**
   * For a file that may not be shown at all, or was sent for one use that is over. From now on nobody can take it, and it goes like any
   * other that nobody uses. A worker that has it in hand has finished long before.
   */
  async takeDown(tx: Tx, orgId: string, kind: MediaKind, id: string): Promise<void> {
    await this.letGo(tx, orgId, kind, id);
    await tx
      .update(mediaFiles)
      .set({ status: 'removed', problem: null })
      .where(eq(mediaFiles.id, id));
  }

  /** Tells the worker to look at it after this long. */
  private async look(
    tx: Tx,
    orgId: string,
    kind: MediaKind,
    fileId: string,
    afterMs: number,
  ): Promise<void> {
    const due = { dueAt: new Date(this.clock.now().getTime() + afterMs), tries: 0 };
    const place = { fileId, orgId, ...due };
    switch (kind) {
      case 'picture':
        await tx
          .insert(mediaQueue)
          .values(place)
          .onConflictDoUpdate({ target: mediaQueue.fileId, set: due });
        return;
      case 'video':
        await tx
          .insert(videoQueue)
          .values(place)
          .onConflictDoUpdate({ target: videoQueue.fileId, set: due });
    }
  }
}
