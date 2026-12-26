import { Body, Controller, Get, HttpCode, Param, Post, Res, UseGuards } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { PERMISSION, type RetriedRefunds } from '@kataar/shared';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { StartCheckoutDto } from '@/modules/checkout/dto/start-checkout.dto.js';
import { CheckoutService } from '@/modules/checkout/services/checkout.service.js';
import { EventRefundsService } from '@/modules/checkout/services/event-refunds.service.js';
import { RefundRequestsService } from '@/modules/checkout/services/refund-requests.service.js';

@Controller('v1')
@UseGuards(PrincipalGuard)
export class CheckoutController {
  constructor(
    private readonly checkouts: CheckoutService,
    private readonly refundRequests: RefundRequestsService,
    private readonly eventRefunds: EventRefundsService,
  ) {}

  /** 201 with a new checkout, or 200 with the one already open for this hold. */
  @Post('holds/:holdId/checkout')
  async start(
    @CurrentPrincipal() principal: Principal,
    @Param('holdId', UuidPipe) holdId: string,
    @Body() body: StartCheckoutDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { checkout, created } = await this.checkouts.start(principal, holdId, body.provider);
    void reply.status(created ? 201 : 200);
    return checkout;
  }

  /** 202: the booking is cancelled now; the money reaches the buyer when the provider pays the refund out. */
  @Post('checkouts/:id/refund')
  @HttpCode(202)
  async refund(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string) {
    await this.refundRequests.refundBooking(principal, id);
    return this.checkouts.get(principal.orgId, id);
  }

  /** 202: a refund the provider refused is sent to it once more. */
  @Post('refunds/:id/retry')
  @HttpCode(202)
  async retryRefund(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string) {
    return this.checkouts.get(principal.orgId, await this.refundRequests.retry(principal, id));
  }

  /** 202: the same for all of an event that were refused. They go one after the other in the background. */
  @Post('events/:id/refunds/retry')
  @HttpCode(202)
  async retryRefunds(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<RetriedRefunds> {
    return { refunds: await this.eventRefunds.retryRefused(principal, id) };
  }

  @Get('checkouts/:id')
  get(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string) {
    assertCan(principal, PERMISSION.ORDER_READ);
    return this.checkouts.get(principal.orgId, id);
  }
}
