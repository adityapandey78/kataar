import { Controller, Get, Query, StreamableFile, UseGuards } from '@nestjs/common';
import type { SalesReport, TillView } from '@kataar/shared';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { ReportQueryDto, TillQueryDto } from '@/modules/sales/dto/report-query.dto.js';
import { OrdersFileService } from '@/modules/sales/services/orders-file.service.js';
import { ReportsService } from '@/modules/sales/services/reports.service.js';
import { TillService } from '@/modules/sales/services/till.service.js';

@Controller('v1/reports')
@UseGuards(PrincipalGuard)
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly ordersFile: OrdersFileService,
    private readonly tills: TillService,
  ) {}

  @Get('sales')
  sales(
    @CurrentPrincipal() principal: Principal,
    @Query() query: ReportQueryDto,
  ): Promise<SalesReport> {
    return this.reports.loadSalesReport(principal, query);
  }

  @Get('till')
  till(@CurrentPrincipal() principal: Principal, @Query() query: TillQueryDto): Promise<TillView> {
    return this.tills.loadTill(principal, query);
  }

  @Get('orders.csv')
  async orders(
    @CurrentPrincipal() principal: Principal,
    @Query() query: ReportQueryDto,
  ): Promise<StreamableFile> {
    const file = await this.ordersFile.open(principal, query);
    return new StreamableFile(file, {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="orders-${query.from}-to-${query.to}.csv"`,
    });
  }
}
