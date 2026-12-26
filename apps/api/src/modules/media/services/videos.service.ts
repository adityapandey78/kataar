import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import {
  MEDIA_ERROR,
  MEDIA_FILE_STATUS,
  MEDIA_KIND,
  type NewVideo,
  PERMISSION,
  type VideoFile,
} from '@kataar/shared';
import { assertConnected, VALKEY } from '@/common/cache/valkey.module.js';
import { VIDEOS_ARE_ON } from '@/common/constants/media.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import { UnavailableError } from '@/common/errors/domain-error.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import type { NewVideoDto } from '@/modules/media/dto/new-video.dto.js';
import { FilesService } from '@/modules/media/services/files.service.js';
import type { MediaRow } from '@/modules/media/types/services.js';

/** Videos on their way in, as pictures are. The worker makes each anew, if it has the programs for it. */
@Injectable()
export class VideosService {
  private readonly logger = new Logger('Videos');

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly storage: MediaStorage,
    private readonly files: FilesService,
    @Inject(VALKEY) private readonly valkey: Redis,
  ) {}

  /** Before somebody sends 200 MB that nobody could open. */
  async assertOn(): Promise<void> {
    this.storage.assertOn();
    if (!(await this.areOn())) {
      throw new UnavailableError(
        MEDIA_ERROR.VIDEOS_OFF,
        'Videos are switched off here. Pictures and everything else work.',
      );
    }
  }

  private async areOn(): Promise<boolean> {
    try {
      assertConnected(this.valkey);
      return (await this.valkey.exists(VIDEOS_ARE_ON)) > 0;
    } catch (error) {
      this.logger.warn(`Nobody can say whether videos are on: ${describeError(error)}`);
      throw new UnavailableError(
        MEDIA_ERROR.VIDEOS_UNKNOWN,
        'We cannot take a video this minute. Nothing was changed. Try again in a moment.',
      );
    }
  }

  async create(principal: Principal, input: NewVideoDto): Promise<NewVideo> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    await this.assertOn();
    return this.createUpload(
      await this.tenantDb.withTenant(principal.orgId, (tx) => this.reserve(tx, principal.orgId)),
      input,
    );
  }

  async sent(principal: Principal, id: string): Promise<VideoFile> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    this.storage.assertOn();
    return this.tenantDb.withTenant(principal.orgId, (tx) =>
      this.markArrived(tx, principal.orgId, id),
    );
  }

  async get(principal: Principal, id: string): Promise<VideoFile> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    this.storage.assertOn();
    return this.tenantDb.withTenant(principal.orgId, (tx) => this.find(tx, id));
  }

  // The rest is for other modules, which have checked who asks

  reserve(tx: Tx, orgId: string): Promise<string> {
    return this.files.reserve(tx, orgId, MEDIA_KIND.VIDEO);
  }

  /** What its sender is told about a place: the address to send the video to. */
  async createUpload(id: string, { type, bytes }: NewVideoDto): Promise<NewVideo> {
    return {
      id,
      status: MEDIA_FILE_STATUS.WAITING,
      problem: null,
      video: null,
      upload: await this.files.createUpload(MEDIA_KIND.VIDEO, id, type, bytes),
    };
  }

  async markArrived(tx: Tx, orgId: string, id: string): Promise<VideoFile> {
    return this.toVideoFile(await this.files.markArrived(tx, orgId, MEDIA_KIND.VIDEO, id));
  }

  async find(tx: Tx, id: string): Promise<VideoFile> {
    return this.toVideoFile(await this.files.find(tx, MEDIA_KIND.VIDEO, id));
  }

  /** For somebody who is about to show it. */
  async takeReady(tx: Tx, id: string): Promise<void> {
    await this.files.takeReady(tx, MEDIA_KIND.VIDEO, id);
  }

  letGo(tx: Tx, orgId: string, id: string): Promise<void> {
    return this.files.letGo(tx, orgId, MEDIA_KIND.VIDEO, id);
  }

  takeDown(tx: Tx, orgId: string, id: string): Promise<void> {
    return this.files.takeDown(tx, orgId, MEDIA_KIND.VIDEO, id);
  }

  private toVideoFile(file: MediaRow): VideoFile {
    // `find` leaves out what is removed, and the worker writes only the problems of a video beside one
    const { id, status, problem } = file as MediaRow & Pick<VideoFile, 'status' | 'problem'>;
    return {
      id,
      status,
      problem,
      video: status === MEDIA_FILE_STATUS.READY ? this.storage.toVideo(file) : null,
    };
  }
}
