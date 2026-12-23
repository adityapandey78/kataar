import { Module } from '@nestjs/common';
import { OrdersController } from '@/modules/sales/controllers/orders.controller.js';
import { ShowsController } from '@/modules/sales/controllers/shows.controller.js';
import { MoneyService } from '@/modules/sales/services/money.service.js';
import { OrdersService } from '@/modules/sales/services/orders.service.js';
import { ShowsService } from '@/modules/sales/services/shows.service.js';

/** What an organizer reads about their shows, orders and money. It changes nothing. */
@Module({ controllers: [ShowsController, OrdersController], providers: [ShowsService, OrdersService, MoneyService] })
export class SalesModule {}
