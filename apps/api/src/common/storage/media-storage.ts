import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Inject, Injectable } from '@nestjs/common';
import { AwsClient } from 'aws4fetch';
import {
  MAX_PICTURE_BYTES,
  MAX_VIDEO_BYTES,
  MEDIA_ERROR,
  MEDIA_KIND,
  type MediaKind,
  type Picture,
  type ShownVideo,
  UPLOAD_SECONDS,
  type Video,
} from '@kataar/shared';
import { UnavailableError } from '@/common/errors/domain-error.js';
import { PICTURE_FILES, pictureSizes, SHARE_FILE } from '@/common/storage/picture-files.js';
import { partsUpTo, readUpTo } from '@/common/storage/read-up-to.js';
import { ENV, type Env } from '@/config/env.js';

/** For one file, up or down. */
const TIMEOUT_MS = 30_000;
/** For a video as it was sent, from the storage to the worker. */
const VIDEO_TIMEOUT_MS = 180_000;
/** A file never changes, so a browser keeps it. Whoever stands in front of the storage asks again every hour, so that a deleted one is gone there too. */
const KEPT = 'public, max-age=31536000, s-maxage=3600, immutable';

export const VIDEO_FILE = 'video.mp4';
export const STILL_FILE = 'still.webp';
/** Every file one of them can have. */
const PUBLISHED: Readonly<Record<MediaKind, readonly string[]>> = {
  [MEDIA_KIND.PICTURE]: PICTURE_FILES,
  [MEDIA_KIND.VIDEO]: [VIDEO_FILE, STILL_FILE],
};

interface Connection {
  client: AwsClient;
  /** Private: what people sent, until it is checked. */
  uploads: string;
  /** What we drew from it, for everybody. */
  published: string;
  publicUrl: string;
}

/**
 * The storage of pictures and videos, of the S3 kind: R2 in production, SeaweedFS on a laptop. Files are written once and never changed.
 */
@Injectable()
export class MediaStorage {
  private readonly connection: Connection | null = null;

  constructor(@Inject(ENV) env: Env) {
    if (
      env.MEDIA_STORAGE_URL &&
      env.MEDIA_STORAGE_KEY_ID &&
      env.MEDIA_STORAGE_SECRET &&
      env.MEDIA_PUBLIC_URL
    ) {
      this.connection = {
        client: new AwsClient({
          accessKeyId: env.MEDIA_STORAGE_KEY_ID,
          secretAccessKey: env.MEDIA_STORAGE_SECRET,
          service: 's3',
          region: 'auto',
          retries: 0,
        }),
        uploads: `${env.MEDIA_STORAGE_URL}/${env.MEDIA_UPLOADS_BUCKET}`,
        published: `${env.MEDIA_STORAGE_URL}/${env.MEDIA_PUBLIC_BUCKET}`,
        publicUrl: env.MEDIA_PUBLIC_URL,
      };
    }
  }

  get isOn(): boolean {
    return this.connection !== null;
  }

  assertOn(): void {
    this.connected();
  }

  /** Where a browser sends a file by itself. The signature covers its type and its size, so the storage takes that one file and no other. */
  async uploadAddress(
    kind: MediaKind,
    id: string,
    type: string,
    bytes: number,
  ): Promise<{ url: string; headers: Record<string, string> }> {
    const { client, uploads } = this.connected();
    const headers = { 'content-type': type };
    const signed = await client.sign(`${uploads}/${id}?X-Amz-Expires=${UPLOAD_SECONDS[kind]}`, {
      method: 'PUT',
      headers: { ...headers, 'content-length': String(bytes) },
      aws: { signQuery: true, allHeaders: true },
    });
    return { url: signed.url, headers };
  }

  /** Null when nothing was sent, or more than the signed address takes. */
  async readUpload(id: string): Promise<Uint8Array | null> {
    const response = await this.ask('GET', `${this.connected().uploads}/${id}`);
    // A sender can add that the file is packed, and `fetch` would unpack a few megabytes to a thousand times as many
    if (response.ok && !response.headers.has('content-encoding')) {
      return readUpTo(response, MAX_PICTURE_BYTES);
    }
    await response.body?.cancel();
    return null;
  }

  /** A video goes to a file on this machine, because it is too large to hold. False when nothing was sent, or more than the signed address takes. */
  async saveUpload(id: string, path: string, signal: AbortSignal): Promise<boolean> {
    const response = await this.ask(
      'GET',
      `${this.connected().uploads}/${id}`,
      { signal },
      VIDEO_TIMEOUT_MS,
    );
    if (response.ok && !response.headers.has('content-encoding')) {
      const reading = partsUpTo(response, MAX_VIDEO_BYTES);
      await pipeline(reading.parts, createWriteStream(path), { signal });
      return !reading.isMore();
    }
    await response.body?.cancel();
    return false;
  }

  async publish(folder: string, file: string, type: string, body: Uint8Array): Promise<void> {
    await this.ask('PUT', `${this.connected().published}/${folder}/${file}`, {
      body: new Uint8Array(body),
      headers: { 'content-type': type, 'cache-control': KEPT },
    });
  }

  async removeUpload(id: string): Promise<void> {
    await this.ask('DELETE', `${this.connected().uploads}/${id}`);
  }

  /** Everything there may be of it. What is not there is no mistake. */
  async removePublished(kind: MediaKind, folder: string): Promise<void> {
    for (const file of PUBLISHED[kind]) {
      await this.ask('DELETE', `${this.connected().published}/${folder}/${file}`);
    }
  }

  /** The addresses of a picture that is ready, or null without one. With the storage turned off nobody has a picture. */
  picture({
    id,
    width,
    height,
  }: {
    id: string | null;
    width: number | null;
    height: number | null;
  }): Picture | null {
    if (!this.connection || id === null || width === null || height === null) {
      return null;
    }
    const url = `${this.connection.publicUrl}/${id}`;
    return {
      id,
      width,
      height,
      sizes: pictureSizes(width).map((size) => ({ width: size.width, url: `${url}/${size.file}` })),
      shareUrl: `${url}/${SHARE_FILE}`,
    };
  }

  /** The same for a video, whose folder is not called like its id. */
  video({
    id,
    publishedAs,
    width,
    height,
    seconds,
  }: Record<'id' | 'publishedAs', string | null> &
    Record<'width' | 'height' | 'seconds', number | null>): Video | null {
    if (
      !this.connection ||
      id === null ||
      publishedAs === null ||
      width === null ||
      height === null ||
      seconds === null
    ) {
      return null;
    }
    const url = `${this.connection.publicUrl}/${publishedAs}`;
    return {
      id,
      width,
      height,
      seconds,
      url: `${url}/${VIDEO_FILE}`,
      stillUrl: `${url}/${STILL_FILE}`,
    };
  }

  /** With what is said in it. */
  shownVideo({
    words,
    ...video
  }: Parameters<MediaStorage['video']>[0] & { words: string | null }): ShownVideo | null {
    const found = this.video(video);
    return found && { ...found, words };
  }

  private connected(): Connection {
    if (!this.connection) {
      throw new UnavailableError(
        MEDIA_ERROR.OFF,
        'Pictures and videos cannot be sent to Kataar right now. Everything else works, and we draw a poster for the event.',
      );
    }
    return this.connection;
  }

  /** Answers 404 as well, which means that there is no such file. */
  private async ask(
    method: string,
    url: string,
    { signal, ...init }: RequestInit = {},
    timeoutMs = TIMEOUT_MS,
  ): Promise<Response> {
    const limit = AbortSignal.timeout(timeoutMs);
    const response = await this.connected().client.fetch(url, {
      ...init,
      method,
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
    });
    if (response.ok || response.status === 404) {
      return response;
    }
    await response.body?.cancel();
    throw new Error(`The media storage answered ${response.status} to ${method}`);
  }
}
