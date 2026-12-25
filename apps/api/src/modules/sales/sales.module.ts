import { Module } from '@nestjs/common';
import { DiscoverModule } from '@/modules/discover/discover.module.js';
import { OrdersController } from '@/modules/sales/controllers/orders.controller.js';
import { ReportsController } from '@/modules/sales/controllers/reports.controller.js';
import { ShowsController } from '@/modules/sales/controllers/shows.controller.js';
import { RefundProgressService } from '@/modules/sales/services/refund-progress.service.js';
import { FairnessService } from '@/modules/sales/services/fairness.service.js';
import { MoneyService } from '@/modules/sales/services/money.service.js';
import { OrdersFileService } from '@/modules/sales/services/orders-file.service.js';
import { OrdersService } from '@/modules/sales/services/orders.service.js';
import { ReportsService } from '@/modules/sales/services/reports.service.js';
import { TillService } from '@/modules/sales/services/till.service.js';
import { ShowsService } from '@/modules/sales/services/shows.service.js';
import { ShieldModule } from '@/modules/shield/shield.module.js';

/** What an organizer reads about their shows, orders and money. It changes nothing. */
@Module({
  imports: [DiscoverModule, ShieldModule],
  controllers: [ShowsController, OrdersController, ReportsController],
  providers: [
    ShowsService,
    FairnessService,
    RefundProgressService,
    OrdersService,
    MoneyService,
    ReportsService,
    OrdersFileService,
    TillService,
  ],
})
export class SalesModule {}
