import { Module } from '@nestjs/common';
import { PicturesController } from '@/modules/media/controllers/pictures.controller.js';
import { VideosController } from '@/modules/media/controllers/videos.controller.js';
import { FilesService } from '@/modules/media/services/files.service.js';
import { PicturesService } from '@/modules/media/services/pictures.service.js';
import { VideosService } from '@/modules/media/services/videos.service.js';

@Module({
  controllers: [PicturesController, VideosController],
  providers: [FilesService, PicturesService, VideosService],
  exports: [PicturesService, VideosService],
})
export class MediaModule {}
