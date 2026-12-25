import { Injectable } from '@nestjs/common';
import {
  MEDIA_FILE_STATUS,
  MEDIA_KIND,
  type NewPicture,
  PERMISSION,
  type PictureFile,
} from '@kataar/shared';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import type { NewPictureDto } from '@/modules/media/dto/new-picture.dto.js';
import { FilesService } from '@/modules/media/services/files.service.js';
import type { MediaRow } from '@/modules/media/types/services.js';

/** Pictures on their way in. The file goes from the browser straight to the storage and never through this process; the worker checks it. */
@Injectable()
export class PicturesService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly storage: MediaStorage,
    private readonly files: FilesService,
  ) {}

  /** A place for one picture, and the address to send it to. */
  async create(principal: Principal, { type, bytes }: NewPictureDto): Promise<NewPicture> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    this.storage.assertOn();
    const id = await this.tenantDb.withTenant(principal.orgId, (tx) =>
      this.files.reserve(tx, principal.orgId, MEDIA_KIND.PICTURE),
    );
    return {
      id,
      status: MEDIA_FILE_STATUS.WAITING,
      problem: null,
      picture: null,
      upload: await this.files.createUpload(MEDIA_KIND.PICTURE, id, type, bytes),
    };
  }

  async sent(principal: Principal, id: string): Promise<PictureFile> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    this.storage.assertOn();
    return this.toPictureFile(
      await this.tenantDb.withTenant(principal.orgId, (tx) =>
        this.files.markArrived(tx, principal.orgId, MEDIA_KIND.PICTURE, id),
      ),
    );
  }

  async get(principal: Principal, id: string): Promise<PictureFile> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    this.storage.assertOn();
    return this.toPictureFile(
      await this.tenantDb.withTenant(principal.orgId, (tx) =>
        this.files.find(tx, MEDIA_KIND.PICTURE, id),
      ),
    );
  }

  /** For an event that is about to show it. */
  async takeReady(tx: Tx, id: string): Promise<{ id: string; width: number; height: number }> {
    const { width, height } = await this.files.takeReady(tx, MEDIA_KIND.PICTURE, id);
    return { id, width: width!, height: height! }; // a check of the table: what is ready has a size
  }

  letGo(tx: Tx, orgId: string, id: string): Promise<void> {
    return this.files.letGo(tx, orgId, MEDIA_KIND.PICTURE, id);
  }

  takeDown(tx: Tx, orgId: string, id: string): Promise<void> {
    return this.files.takeDown(tx, orgId, MEDIA_KIND.PICTURE, id);
  }

  private toPictureFile(file: MediaRow): PictureFile {
    // `find` leaves out what is removed, and the worker writes only the problems of a picture beside one
    const { id, status, problem } = file as MediaRow & Pick<PictureFile, 'status' | 'problem'>;
    return {
      id,
      status,
      problem,
      picture: status === MEDIA_FILE_STATUS.READY ? this.storage.toPicture(file) : null,
    };
  }
}
