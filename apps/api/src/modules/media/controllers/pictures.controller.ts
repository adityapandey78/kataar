import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { NewPictureDto } from '@/modules/media/dto/new-picture.dto.js';
import { PicturesService } from '@/modules/media/services/pictures.service.js';

@Controller('v1/pictures')
@UseGuards(PrincipalGuard)
export class PicturesController {
  constructor(private readonly pictures: PicturesService) {}

  @Post()
  create(@CurrentPrincipal() principal: Principal, @Body() body: NewPictureDto) {
    return this.pictures.create(principal, body);
  }

  @Post(':id/sent')
  @HttpCode(200)
  sent(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string) {
    return this.pictures.sent(principal, id);
  }

  @Get(':id')
  get(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string) {
    return this.pictures.get(principal, id);
  }
}
