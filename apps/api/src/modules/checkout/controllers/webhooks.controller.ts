import { Controller, HttpCode, NotFoundException, Param, Post, type RawBodyRequest, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { PAYMENT_PROVIDER_NAMES, type PaymentProviderName } from '../../../common/constants/payments.js';
import { PaymentProviders } from '../../payments/services/payment-providers.js';
import { CheckoutService } from '../services/checkout.service.js';

/** Public: payment providers call these. Each request is trusted only once its signature checks out. */
@Controller('v1/webhooks')
export class WebhooksController {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly providers: PaymentProviders,
  ) {}

  @Post(':provider')
  @HttpCode(200)
  async receive(@Param('provider') name: string, @Req() request: RawBodyRequest<FastifyRequest>) {
    const provider = isProviderName(name) ? this.providers.find(name) : undefined;
    if (!provider) throw new NotFoundException();
    await this.checkout.receiveWebhook(provider, request.rawBody, request.headers);
    return { received: true };
  }
}

const isProviderName = (name: string): name is PaymentProviderName => (PAYMENT_PROVIDER_NAMES as readonly string[]).includes(name);
