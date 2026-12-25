import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NewPicture, PictureFile } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { MAX_CHECKING_PER_ORGANIZATION, MAX_FILES_PER_ORGANIZATION, UNUSED_FILE_MS } from '@/common/constants/media.js';
import { oneRow, type Tx } from '@/common/db/db.js';
import { mediaFiles, mediaQueue } from '@/common/db/schema/index.js';
import { oneAtATime } from '@/common/db/one-at-a-time.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { DomainError } from '@/common/errors/domain-error.js';
import { MediaStorage, UPLOAD_SECONDS } from '@/common/storage/media-storage.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import type { NewPictureDto } from '@/modules/media/dto/new-picture.dto.js';

/** Pages drawn a moment ago still show the picture that was replaced. */
const STILL_SHOWN_MS = 60 * 60 * 1000;

/** Pictures on their way in. The file goes from the browser straight to the storage and never through this process; the worker checks it. */
@Injectable()
export class PicturesService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly storage: MediaStorage,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** A place for one picture, and the address to send it to. */
  async create(principal: Principal, { type, bytes }: NewPictureDto): Promise<NewPicture> {
    assertCan(principal, 'catalog.write');
    const { orgId } = principal;
    const now = this.clock.now();
    this.storage.assertOn();
    const id = await this.tenantDb.withTenant(orgId, async (tx) => {
      await oneAtATime(tx, orgId);
      if ((await tx.$count(mediaFiles)) >= MAX_FILES_PER_ORGANIZATION) {
        throw new DomainError('media.too_many', `An organization can keep ${MAX_FILES_PER_ORGANIZATION} pictures. Take some off events that are over, and there is room again within a day.`);
      }
      const file = oneRow(await tx.insert(mediaFiles).values({ orgId, createdAt: now }).returning({ id: mediaFiles.id }));
      await tx.insert(mediaQueue).values({ fileId: file.id, orgId, dueAt: new Date(now.getTime() + UNUSED_FILE_MS) });
      return file.id;
    });
    const upload = await this.storage.uploadAddress(id, type, bytes);
    return { id, status: 'waiting', problem: null, picture: null, upload: { ...upload, expiresAt: new Date(now.getTime() + UPLOAD_SECONDS * 1000) } };
  }

  /** The file is there, so the worker can check it. Said twice, it is checked once. */
  async sent(principal: Principal, id: string): Promise<PictureFile> {
    assertCan(principal, 'catalog.write');
    this.storage.assertOn();
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      await oneAtATime(tx, principal.orgId);
      const [arrived] = await tx.update(mediaFiles).set({ status: 'checking' }).where(and(eq(mediaFiles.id, id), eq(mediaFiles.status, 'waiting'))).returning({ id: mediaFiles.id });
      if (arrived) {
        if ((await tx.$count(mediaFiles, eq(mediaFiles.status, 'checking'))) > MAX_CHECKING_PER_ORGANIZATION) {
          throw new DomainError('media.still_checking', 'We are still checking your last pictures. Send this one again in a minute.');
        }
        await tx.update(mediaQueue).set({ dueAt: this.clock.now() }).where(eq(mediaQueue.fileId, id));
      }
      return this.find(tx, id);
    });
  }

  async get(principal: Principal, id: string): Promise<PictureFile> {
    assertCan(principal, 'catalog.write');
    this.storage.assertOn();
    return this.tenantDb.withTenant(principal.orgId, (tx) => this.find(tx, id));
  }

  /** For an event that is about to show it. Holds the picture until the end of the transaction, so that the worker does not delete it meanwhile. */
  async take(tx: Tx, id: string): Promise<{ id: string; width: number; height: number }> {
    const [file] = await tx.select().from(mediaFiles).where(eq(mediaFiles.id, id)).for('key share');
    if (!file || file.status === 'removed') throw new NotFoundException('Picture not found');
    if (file.status !== 'ready' || file.width === null || file.height === null) {
      throw new DomainError('media.not_ready', 'This picture cannot be used, because it is still being checked or was refused.');
    }
    return { id, width: file.width, height: file.height };
  }

  /** An event no longer shows it. The worker deletes it in a while, unless something else does. */
  async letGo(tx: Tx, orgId: string, id: string): Promise<void> {
    // The worker locks it too before it looks who uses it
    await tx.select({ id: mediaFiles.id }).from(mediaFiles).where(eq(mediaFiles.id, id)).for('update');
    const due = { dueAt: new Date(this.clock.now().getTime() + STILL_SHOWN_MS), tries: 0 };
    await tx.insert(mediaQueue).values({ fileId: id, orgId, ...due }).onConflictDoUpdate({ target: mediaQueue.fileId, set: due });
  }

  /** For a picture that may not be shown at all. From now on no event can take it, and its files go like those of any other that nobody uses. */
  async takeDown(tx: Tx, orgId: string, id: string): Promise<void> {
    await this.letGo(tx, orgId, id);
    await tx.update(mediaFiles).set({ status: 'removed', problem: null }).where(eq(mediaFiles.id, id));
  }

  private async find(tx: Tx, id: string): Promise<PictureFile> {
    const [file] = await tx.select().from(mediaFiles).where(eq(mediaFiles.id, id));
    if (!file || file.status === 'removed') throw new NotFoundException('Picture not found');
    return { id, status: file.status, problem: file.problem, picture: file.status === 'ready' ? this.storage.picture(file) : null };
  }
}
