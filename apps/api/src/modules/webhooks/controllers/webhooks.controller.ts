import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type {
  NewWebhook,
  WebhookDeliveries,
  WebhookDelivery,
  WebhookList,
  WebhookView,
} from '@kataar/shared';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import { IdempotencyExempt } from '@/common/idempotency/idempotency-exempt.decorator.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import {
  CreateWebhookDto,
  DeliveriesQueryDto,
  UpdateWebhookDto,
} from '@/modules/webhooks/dto/webhook.dto.js';
import { DeliveriesService } from '@/modules/webhooks/services/deliveries.service.js';
import { WebhooksService } from '@/modules/webhooks/services/webhooks.service.js';

@Controller('v1/webhooks')
@UseGuards(PrincipalGuard)
export class WebhooksController {
  constructor(
    private readonly webhooks: WebhooksService,
    private readonly deliveries: DeliveriesService,
  ) {}

  @Get()
  async list(@CurrentPrincipal() principal: Principal): Promise<WebhookList> {
    return { data: await this.webhooks.list(principal) };
  }

  @Post()
  @IdempotencyExempt()
  create(
    @CurrentPrincipal() principal: Principal,
    @Body() body: CreateWebhookDto,
  ): Promise<NewWebhook> {
    return this.webhooks.create(principal, body);
  }

  @Get(':id')
  get(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<WebhookView> {
    return this.webhooks.get(principal, id);
  }

  @Patch(':id')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: UpdateWebhookDto,
  ): Promise<WebhookView> {
    return this.webhooks.update(principal, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<void> {
    return this.webhooks.remove(principal, id);
  }

  @Get(':id/deliveries')
  listDeliveries(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() query: DeliveriesQueryDto,
  ): Promise<WebhookDeliveries> {
    return this.deliveries.list(principal, id, query);
  }

  @Post(':id/test')
  test(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<WebhookDelivery> {
    return this.deliveries.sendTest(principal, id);
  }

  @Post(':id/deliveries/:deliveryId/resend')
  resend(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('deliveryId', UuidPipe) deliveryId: string,
  ): Promise<WebhookDelivery> {
    return this.deliveries.sendAgain(principal, id, deliveryId);
  }
}
