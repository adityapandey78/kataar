import { Injectable } from '@nestjs/common';
import type { NewPicture, PictureFile } from '@kataar/shared';
import type { Tx } from '@/common/db/db.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import type { NewPictureDto } from '@/modules/media/dto/new-picture.dto.js';
import { FilesService, type MediaRow } from '@/modules/media/services/files.service.js';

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
    assertCan(principal, 'catalog.write');
    this.storage.assertOn();
    const id = await this.tenantDb.withTenant(principal.orgId, (tx) =>
      this.files.place(tx, principal.orgId, 'picture'),
    );
    return {
      id,
      status: 'waiting',
      problem: null,
      picture: null,
      upload: await this.files.upload('picture', id, type, bytes),
    };
  }

  async sent(principal: Principal, id: string): Promise<PictureFile> {
    assertCan(principal, 'catalog.write');
    this.storage.assertOn();
    return this.told(
      await this.tenantDb.withTenant(principal.orgId, (tx) =>
        this.files.arrived(tx, principal.orgId, 'picture', id),
      ),
    );
  }

  async get(principal: Principal, id: string): Promise<PictureFile> {
    assertCan(principal, 'catalog.write');
    this.storage.assertOn();
    return this.told(
      await this.tenantDb.withTenant(principal.orgId, (tx) => this.files.find(tx, 'picture', id)),
    );
  }

  /** For an event that is about to show it. */
  async take(tx: Tx, id: string): Promise<{ id: string; width: number; height: number }> {
    const { width, height } = await this.files.take(tx, 'picture', id);
    return { id, width: width!, height: height! }; // a check of the table: what is ready has a size
  }

  letGo(tx: Tx, orgId: string, id: string): Promise<void> {
    return this.files.letGo(tx, orgId, 'picture', id);
  }

  takeDown(tx: Tx, orgId: string, id: string): Promise<void> {
    return this.files.takeDown(tx, orgId, 'picture', id);
  }

  private told(file: MediaRow): PictureFile {
    // `find` leaves out what is removed, and the worker writes only the problems of a picture beside one
    const { id, status, problem } = file as MediaRow & Pick<PictureFile, 'status' | 'problem'>;
    return { id, status, problem, picture: status === 'ready' ? this.storage.picture(file) : null };
  }
}
