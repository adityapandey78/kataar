import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { NewVideoDto } from '@/modules/media/dto/new-video.dto.js';
import { VideosService } from '@/modules/media/services/videos.service.js';

@Controller('v1/videos')
@UseGuards(PrincipalGuard)
export class VideosController {
  constructor(private readonly videos: VideosService) {}

  @Post()
  create(@CurrentPrincipal() principal: Principal, @Body() body: NewVideoDto) {
    return this.videos.create(principal, body);
  }

  @Post(':id/sent')
  @HttpCode(200)
  sent(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string) {
    return this.videos.sent(principal, id);
  }

  @Get(':id')
  get(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string) {
    return this.videos.get(principal, id);
  }
}
