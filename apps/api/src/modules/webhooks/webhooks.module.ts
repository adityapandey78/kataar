import { Module } from '@nestjs/common';
import { WebhooksController } from '@/modules/webhooks/controllers/webhooks.controller.js';
import { DeliveriesService } from '@/modules/webhooks/services/deliveries.service.js';
import { WebhooksService } from '@/modules/webhooks/services/webhooks.service.js';

@Module({ controllers: [WebhooksController], providers: [WebhooksService, DeliveriesService] })
export class WebhooksModule {}
