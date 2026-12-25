import { Module } from '@nestjs/common';
import { PicturesController } from '@/modules/media/controllers/pictures.controller.js';
import { PicturesService } from '@/modules/media/services/pictures.service.js';

@Module({ controllers: [PicturesController], providers: [PicturesService], exports: [PicturesService] })
export class MediaModule {}
