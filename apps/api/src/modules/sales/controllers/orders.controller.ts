import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import type { MoneyView, OrderList, OrderView } from '@kataar/shared';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { OrdersQueryDto } from '@/modules/sales/dto/list-query.dto.js';
import { MoneyService } from '@/modules/sales/services/money.service.js';
import { OrdersService } from '@/modules/sales/services/orders.service.js';

@Controller('v1')
@UseGuards(PrincipalGuard)
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly money: MoneyService,
  ) {}

  @Get('orders')
  list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: OrdersQueryDto,
  ): Promise<OrderList> {
    return this.orders.list(principal, query);
  }

  @Get('orders/:id')
  get(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<OrderView> {
    return this.orders.get(principal, id);
  }

  @Get('money')
  view(@CurrentPrincipal() principal: Principal): Promise<MoneyView> {
    return this.money.loadMoney(principal);
  }
}
