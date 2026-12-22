import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Res, UseGuards } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import type { Principal } from '../../../common/types/principal.js';
import { CurrentPrincipal } from '../../auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '../../auth/guards/principal.guard.js';
import { StartCheckoutDto } from '../dto/start-checkout.dto.js';
import { CheckoutService } from '../services/checkout.service.js';

@Controller('v1')
@UseGuards(PrincipalGuard)
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  /** 201 with a new checkout, or 200 with the one already open for this hold. */
  @Post('holds/:holdId/checkout')
  async start(
    @CurrentPrincipal() principal: Principal,
    @Param('holdId', ParseUUIDPipe) holdId: string,
    @Body() body: StartCheckoutDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { checkout, created } = await this.checkout.start(principal, holdId, body.provider);
    void reply.status(created ? 201 : 200);
    return checkout;
  }

  /** 202: the booking is cancelled now; the money reaches the buyer when the provider pays the refund out. */
  @Post('checkouts/:id/refund')
  @HttpCode(202)
  refund(@CurrentPrincipal() principal: Principal, @Param('id', ParseUUIDPipe) id: string) {
    return this.checkout.refund(principal, id);
  }

  @Get('checkouts/:id')
  get(@CurrentPrincipal() principal: Principal, @Param('id', ParseUUIDPipe) id: string) {
    return this.checkout.get(principal.orgId, id);
  }
}
