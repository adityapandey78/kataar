import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ADMISSION_HEADER, CHECK_HEADER, type SeriesDates, type StoreHome } from '@kataar/shared';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import type { Buyer } from '@/common/types/principal.js';
import { StartCheckoutDto } from '@/modules/checkout/dto/start-checkout.dto.js';
import { CheckoutService } from '@/modules/checkout/services/checkout.service.js';
import { ReturnsService } from '@/modules/checkout/services/returns.service.js';
import { PlaceHoldDto } from '@/modules/inventory/dto/place-hold.dto.js';
import { BookingsService } from '@/modules/inventory/services/bookings.service.js';
import { HoldsService } from '@/modules/inventory/services/holds.service.js';
import { BuyerGuard, CurrentBuyer } from '@/modules/store/guards/buyer.guard.js';
import { StoreService } from '@/modules/store/services/store.service.js';
import { TicketsService } from '@/modules/tickets/services/tickets.service.js';
import { ReportEventDto } from '@/modules/trust/dto/report-event.dto.js';
import { EventReportsService } from '@/modules/trust/services/event-reports.service.js';

/** What anyone can see of an organizer's store. */
@Controller('v1/store/:store')
export class StoreController {
  constructor(
    private readonly stores: StoreService,
    private readonly reports: EventReportsService,
  ) {}

  @Get()
  async home(@Param('store') slug: string): Promise<StoreHome> {
    const { orgId, ...store } = await this.stores.find(slug);
    return { ...store, ...(await this.stores.loadUpcomingEvents(orgId)) };
  }

  @Get('events/:eventId')
  async event(@Param('store') slug: string, @Param('eventId', UuidPipe) eventId: string) {
    const { orgId } = await this.stores.find(slug);
    return this.stores.loadEvent(orgId, eventId);
  }

  @Get('series/:seriesId')
  async series(
    @Param('store') slug: string,
    @Param('seriesId', UuidPipe) seriesId: string,
  ): Promise<SeriesDates> {
    const { orgId } = await this.stores.find(slug);
    return this.stores.loadSeries(orgId, seriesId);
  }

  /** From anybody, without an account. The answer has nothing in it, so that nobody learns what others have sent. */
  @Post('events/:eventId/reports')
  @HttpCode(204)
  async report(
    @Param('store') slug: string,
    @Param('eventId', UuidPipe) eventId: string,
    @Body() body: ReportEventDto,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    await this.reports.add(
      await this.stores.findOrgOfEvent(slug, eventId),
      eventId,
      body,
      request.ip,
    );
  }
}

/** What a signed-in buyer does in it, on their own holds, checkouts and tickets only. */
@Controller('v1/store/:store')
@UseGuards(BuyerGuard)
export class BuyerController {
  constructor(
    private readonly holds: HoldsService,
    private readonly bookings: BookingsService,
    private readonly checkout: CheckoutService,
    private readonly returns: ReturnsService,
    private readonly tickets: TicketsService,
  ) {}

  @Post('events/:eventId/holds')
  placeHold(
    @CurrentBuyer() buyer: Buyer,
    @Param('eventId', UuidPipe) eventId: string,
    @Body() body: PlaceHoldDto,
    @Headers(ADMISSION_HEADER) admission?: string,
    @Headers(CHECK_HEADER) check?: string,
  ) {
    return this.holds.place(buyer, eventId, body, { admission, check });
  }

  @Get('holds/:id')
  hold(@CurrentBuyer() buyer: Buyer, @Param('id', UuidPipe) id: string) {
    return this.holds.get(buyer, id);
  }

  @Delete('holds/:id')
  @HttpCode(204)
  releaseHold(@CurrentBuyer() buyer: Buyer, @Param('id', UuidPipe) id: string): Promise<void> {
    return this.holds.release(buyer, id);
  }

  /** For free tickets; anything with a price goes through a checkout. */
  @Post('holds/:id/claim')
  claimFree(@CurrentBuyer() buyer: Buyer, @Param('id', UuidPipe) id: string) {
    return this.bookings.claimFree(buyer, id);
  }

  /** 201 with a new checkout, or 200 with the one already open for this hold. */
  @Post('holds/:id/checkout')
  async startCheckout(
    @CurrentBuyer() buyer: Buyer,
    @Param('id', UuidPipe) holdId: string,
    @Body() body: StartCheckoutDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { checkout, created } = await this.checkout.start(buyer, holdId, body.provider);
    void reply.status(created ? 201 : 200);
    return checkout;
  }

  @Get('checkouts/:id')
  getCheckout(@CurrentBuyer() buyer: Buyer, @Param('id', UuidPipe) id: string) {
    return this.checkout.get(buyer.orgId, id, buyer.userId);
  }

  /** After the event was moved to another date: all tickets of one order, for all of its money. */
  @Post('bookings/:id/return')
  @HttpCode(204)
  giveBack(@CurrentBuyer() buyer: Buyer, @Param('id', UuidPipe) id: string): Promise<void> {
    return this.returns.returnOrder(buyer, id);
  }

  @Get('tickets')
  wallet(@CurrentBuyer() buyer: Buyer) {
    return this.tickets.loadWallet(buyer.orgId, buyer.userId);
  }

  @Get('tickets/:id/codes')
  @Header('cache-control', 'no-store')
  ticketCodes(@CurrentBuyer() buyer: Buyer, @Param('id', UuidPipe) id: string) {
    return this.tickets.createCodes(buyer.orgId, buyer.userId, id);
  }
}
