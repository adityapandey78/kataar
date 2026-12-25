import { Global, Module } from '@nestjs/common';
import { MediaStorage } from '@/common/storage/media-storage.js';

@Global()
@Module({ providers: [MediaStorage], exports: [MediaStorage] })
export class StorageModule {}
