import { Controller, Get, Query } from '@nestjs/common';
import type { Discovery } from '@kataar/shared';
import { DiscoverQueryDto } from '@/modules/discover/dto/discover-query.dto.js';
import { DiscoverService } from '@/modules/discover/services/discover.service.js';

@Controller('v1/discover')
export class DiscoverController {
  constructor(private readonly discover: DiscoverService) {}

  @Get()
  find(@Query() query: DiscoverQueryDto): Promise<Discovery> {
    return this.discover.find(query);
  }
}
