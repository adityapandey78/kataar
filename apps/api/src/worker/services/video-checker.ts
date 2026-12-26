import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { MINUTE_MS, VIDEO_PROBLEM } from '@kataar/shared';
import { assertConnected, VALKEY } from '@/common/cache/valkey.module.js';
import { VIDEOS_ARE_ON } from '@/common/constants/media.js';
import { eventGreetings, events } from '@/common/db/schema/index.js';
import { describeError } from '@/common/errors/describe-error.js';
import { MediaStorage, STILL_FILE, VIDEO_FILE } from '@/common/storage/media-storage.js';
import type { Tx } from '@/common/types/db.js';
import { ENV, type Env } from '@/config/env.js';
import { makeVideo } from '@/worker/helpers/make-video.js';
import { pause } from '@/worker/helpers/until-stopped.js';
import { toolPaths, whatIsMissing } from '@/worker/helpers/video-tools.js';
import { FileQueue } from '@/worker/services/file-queue.js';
import type { MadeVideo, VideoTools } from '@/worker/types/helpers.js';
import type { Checked } from '@/worker/types/services.js';

/** For making one anew. A minute of 4K takes two on a laptop, and a small server has longer (docs/benchmarks/phase-5.5.md). */
const WORK_MS = 10 * MINUTE_MS;
// Longer than that, with fetching it (3) and publishing it (1). ponytail: a worker that dies without a word leaves its video for this long; one that is stopped hands it over at once. Say every minute that it is still at work, and make this shorter, if workers ever die often.
const LEASE_MS = 15 * MINUTE_MS;
/** How often the API hears that videos are on, and how long it believes it: longer than a new version takes to start. */
const TELL_EVERY_MS = MINUTE_MS;
const TOLD_FOR_SECONDS = 600;
/** Where it works on a video, in the folder of the machine for such things. */
const FOLDER = 'kataar-video-';

/** Makes the videos that arrived anew, one at a time and behind everything else this machine does. Only with the programs for it. */
@Injectable()
export class VideoChecker {
  private readonly logger = new Logger('VideoChecker');
  private readonly tools: VideoTools;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(VALKEY) private readonly valkey: Redis,
    private readonly files: FileQueue,
    private readonly storage: MediaStorage,
  ) {
    this.tools = toolPaths(env);
  }

  async run(signal: AbortSignal, workMs = WORK_MS): Promise<void> {
    if (!this.storage.isOn) {
      return;
    }
    const missing = await whatIsMissing(this.tools, signal);
    if (signal.aborted) {
      return;
    }
    await this.clearLeftovers();
    const work = { kind: 'video', leaseMs: LEASE_MS, isUsed } as const;
    if (missing !== null) {
      this.logger.warn(`Videos are off here: ${missing}`);
      // What Kataar took down, or nobody uses, is deleted all the same
      await this.files.run(signal, { ...work, check: null });
      return;
    }
    await Promise.all([
      this.tellThatVideosAreOn(signal),
      this.files.run(signal, {
        ...work,
        check: (id, folder) => this.check(id, folder, workMs, signal),
      }),
    ]);
  }

  private async tellThatVideosAreOn(signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      try {
        assertConnected(this.valkey);
        await this.valkey.set(VIDEOS_ARE_ON, '1', 'EX', TOLD_FOR_SECONDS);
        await pause(TELL_EVERY_MS, signal);
      } catch (error) {
        this.logger.warn(`The API cannot be told that videos are on: ${describeError(error)}`);
        await pause(1_000, signal);
      }
    }
  }

  private async check(
    id: string,
    publicFolder: string,
    workMs: number,
    stopping: AbortSignal,
  ): Promise<Checked> {
    await this.clearLeftovers();
    const folder = join(tmpdir(), FOLDER + id);
    await rm(folder, { recursive: true, force: true });
    try {
      await mkdir(folder);
      const sent = join(folder, 'sent');
      if (!(await this.storage.saveUpload(id, sent, stopping))) {
        return { problem: 'missing' };
      }
      const made = await this.makeInTime(sent, folder, workMs, stopping);
      if (made.problem !== null) {
        return made;
      }
      await this.storage.publish(publicFolder, STILL_FILE, 'image/webp', made.still);
      await this.storage.publish(publicFolder, VIDEO_FILE, 'video/mp4', made.video);
      return { problem: null, width: made.width, height: made.height, seconds: made.seconds };
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }

  private async makeInTime(
    sent: string,
    folder: string,
    workMs: number,
    stopping: AbortSignal,
  ): Promise<MadeVideo> {
    const limit = AbortSignal.timeout(workMs);
    try {
      return await makeVideo(sent, folder, {
        tools: this.tools,
        signal: AbortSignal.any([stopping, limit]),
      });
    } catch (error) {
      // It would take as long the next time
      if (limit.aborted && !stopping.aborted) {
        return { problem: VIDEO_PROBLEM.TOO_SLOW };
      }
      throw error;
    }
  }

  /** What a worker left here when it died, with what somebody sent in it. By the clock of the machine, as the folders are. */
  private async clearLeftovers(): Promise<void> {
    // Without the folder nothing can be made either, and that is where it is said
    for (const name of await readdir(tmpdir()).catch(() => [])) {
      if (!name.startsWith(FOLDER)) {
        continue;
      }
      const path = join(tmpdir(), name);
      // Another worker on this machine clears up as well, or is still at work in it
      const found = await stat(path).catch(() => null);
      if (found && found.mtimeMs < Date.now() - LEASE_MS) {
        await rm(path, { recursive: true, force: true });
      }
    }
  }
}

/** Also by a greeting that its organizer has not looked at yet. */
const isUsed = async (tx: Tx, id: string): Promise<boolean> => {
  const [event] = await tx
    .select({ id: events.id })
    .from(events)
    .where(eq(events.videoId, id))
    .limit(1);
  if (event) {
    return true;
  }
  const [greeting] = await tx
    .select({ id: eventGreetings.id })
    .from(eventGreetings)
    .where(eq(eventGreetings.fileId, id))
    .limit(1);
  return greeting !== undefined;
};
