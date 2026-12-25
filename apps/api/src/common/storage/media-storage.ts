import { Inject, Injectable } from '@nestjs/common';
import { AwsClient } from 'aws4fetch';
import { MAX_PICTURE_BYTES, type Picture } from '@kataar/shared';
import { UnavailableError } from '@/common/errors/domain-error.js';
import { PICTURE_FILES, pictureSizes, SHARE_FILE } from '@/common/storage/picture-files.js';
import { readUpTo } from '@/common/storage/read-up-to.js';
import { ENV, type Env } from '@/config/env.js';

/** How long the address to send a file to is good for. */
export const UPLOAD_SECONDS = 600;
/** For one file, up or down. */
const TIMEOUT_MS = 30_000;
/** A file never changes, so a browser keeps it. Whoever stands in front of the storage asks again every hour, so that a deleted one is gone there too. */
const KEPT = 'public, max-age=31536000, s-maxage=3600, immutable';

interface Connection {
  client: AwsClient;
  /** Private: what people sent, until it is checked. */
  uploads: string;
  /** What we drew from it, for everybody. */
  published: string;
  publicUrl: string;
}

/**
 * The storage of pictures, of the S3 kind: R2 in production, SeaweedFS on a laptop. Files are written once and never changed.
 */
@Injectable()
export class MediaStorage {
  private readonly connection: Connection | null = null;

  constructor(@Inject(ENV) env: Env) {
    if (env.MEDIA_STORAGE_URL && env.MEDIA_STORAGE_KEY_ID && env.MEDIA_STORAGE_SECRET && env.MEDIA_PUBLIC_URL) {
      this.connection = {
        client: new AwsClient({ accessKeyId: env.MEDIA_STORAGE_KEY_ID, secretAccessKey: env.MEDIA_STORAGE_SECRET, service: 's3', region: 'auto', retries: 0 }),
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
  async uploadAddress(id: string, type: string, bytes: number): Promise<{ url: string; headers: Record<string, string> }> {
    const { client, uploads } = this.connected();
    const headers = { 'content-type': type };
    const signed = await client.sign(`${uploads}/${id}?X-Amz-Expires=${UPLOAD_SECONDS}`, {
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
    if (response.ok && !response.headers.has('content-encoding')) return readUpTo(response, MAX_PICTURE_BYTES);
    await response.body?.cancel();
    return null;
  }

  async publish(id: string, file: string, type: string, body: Uint8Array): Promise<void> {
    await this.ask('PUT', `${this.connected().published}/${id}/${file}`, { body: new Uint8Array(body), headers: { 'content-type': type, 'cache-control': KEPT } });
  }

  async removeUpload(id: string): Promise<void> {
    await this.ask('DELETE', `${this.connected().uploads}/${id}`);
  }

  /** Everything there may be of it. What is not there is no mistake. */
  async removePublished(id: string): Promise<void> {
    for (const file of PICTURE_FILES) await this.ask('DELETE', `${this.connected().published}/${id}/${file}`);
  }

  /** The addresses of a picture that is ready, or null without one. With the storage turned off nobody has a picture. */
  picture({ id, width, height }: { id: string | null; width: number | null; height: number | null }): Picture | null {
    if (!this.connection || id === null || width === null || height === null) return null;
    const url = `${this.connection.publicUrl}/${id}`;
    return { id, width, height, sizes: pictureSizes(width).map((size) => ({ width: size.width, url: `${url}/${size.file}` })), shareUrl: `${url}/${SHARE_FILE}` };
  }

  private connected(): Connection {
    if (!this.connection) throw new UnavailableError('media.off', 'Pictures cannot be sent to Kataar right now. Everything else works, and we draw a poster for the event.');
    return this.connection;
  }

  /** Answers 404 as well, which means that there is no such file. */
  private async ask(method: string, url: string, init: RequestInit = {}): Promise<Response> {
    const response = await this.connected().client.fetch(url, { ...init, method, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.ok || response.status === 404) return response;
    await response.body?.cancel();
    throw new Error(`The picture storage answered ${response.status} to ${method}`);
  }
}
