import {
  Controller,
  Get,
  Header,
  Logger,
  Param,
  Req,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { describeError } from '@/common/errors/describe-error.js';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import { LiveAvailability } from '@/modules/realtime/services/live-availability.service.js';
import { StoreService } from '@/modules/store/services/store.service.js';

/** Open seat maps one process serves; more are turned away to another instance instead of slowing everyone down. */
const MAX_VIEWERS = 20_000;
/** Which seats there are never changes once an event is published. */
const CACHE_STATIC = 'public, max-age=3600';
/** But an organizer may still move sections on the map. */
const CACHE_MAP = 'public, max-age=300';

/** The seat map anyone can watch. */
@Controller('v1/store/:store/events/:eventId')
export class RealtimeController {
  private readonly logger = new Logger('RealtimeController');

  constructor(
    private readonly stores: StoreService,
    private readonly inventory: InventoryService,
    private readonly live: LiveAvailability,
  ) {}

  @Get('seatmap')
  @Header('cache-control', CACHE_MAP)
  async seatMap(@Param('store') slug: string, @Param('eventId', UuidPipe) eventId: string) {
    return this.inventory.loadSeatMap(await this.stores.findOrgOfEvent(slug, eventId), eventId);
  }

  @Get('sections/:sectionId/seats')
  @Header('cache-control', CACHE_STATIC)
  async sectionSeats(
    @Param('store') slug: string,
    @Param('eventId', UuidPipe) eventId: string,
    @Param('sectionId', UuidPipe) sectionId: string,
  ) {
    return this.inventory.loadSeatIds(
      await this.stores.findOrgOfEvent(slug, eventId),
      eventId,
      sectionId,
    );
  }

  /** Server-sent events: one `snapshot`, then a `delta` whenever something changes. */
  @Get('live')
  async watch(
    @Param('store') slug: string,
    @Param('eventId', UuidPipe) eventId: string,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    if (this.live.viewerCount >= MAX_VIEWERS) {
      throw new ServiceUnavailableException('Too many viewers here; try again');
    }
    const orgId = await this.stores.findOrgOfEvent(slug, eventId);
    try {
      await this.live.prepare(orgId, eventId);
    } catch (error) {
      this.logger.warn(describeError(error));
      throw new ServiceUnavailableException('Live availability is not ready; try again');
    }
    const hasLeftMeanwhile = request.raw.destroyed;
    if (hasLeftMeanwhile) {
      return;
    }

    // From here the response is written directly. Headers set so far (CORS) are kept.
    reply.hijack();
    const stream = reply.raw;
    stream.writeHead(200, {
      ...(reply.getHeaders() as Record<string, string>),
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-accel-buffering': 'no',
    });
    // Spread out, so a restarted instance's viewers do not all come back in the same moment.
    stream.write(`retry: ${1000 + Math.floor(Math.random() * 4000)}\n\n`);
    const leave = this.live.join(orgId, eventId, stream);
    stream.on('close', leave);
    stream.on('error', leave);
  }
}
