import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import type {
  EventCancellation,
  ExploreAnswer,
  FairnessReport,
  ShowDates,
  ShowList,
  ShowNames,
  ShowSales,
} from '@kataar/shared';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { ShowsQueryDto } from '@/modules/sales/dto/list-query.dto.js';
import { FairnessService } from '@/modules/sales/services/fairness.service.js';
import { RefundProgressService } from '@/modules/sales/services/refund-progress.service.js';
import { ShowsService } from '@/modules/sales/services/shows.service.js';

/** The whole team may see how shows sell; only those who may see orders see the money. */
@Controller('v1/events')
@UseGuards(PrincipalGuard)
export class ShowsController {
  constructor(
    private readonly shows: ShowsService,
    private readonly fairness: FairnessService,
    private readonly progress: RefundProgressService,
  ) {}

  @Get()
  list(@CurrentPrincipal() principal: Principal, @Query() query: ShowsQueryDto): Promise<ShowList> {
    return this.shows.list(principal, query);
  }

  /** To choose from. Drafts are not among them: nothing was sold for one. */
  @Get('names')
  names(@CurrentPrincipal() principal: Principal): Promise<ShowNames> {
    return this.shows.listNames(principal);
  }

  @Get(':id/sales')
  sales(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<ShowSales> {
    return this.shows.loadSales(principal, id);
  }

  @Get(':id/dates')
  dates(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<ShowDates> {
    return this.shows.listDates(principal, id);
  }

  /** Why Explore does not show it stands with the event (`explore`). */
  @Get(':id/explore')
  async explore(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<ExploreAnswer> {
    return { place: await this.shows.findOnExplore(principal, id) };
  }

  /** Before it is cancelled: whom that concerns. After: how far the refunds are. */
  @Get(':id/cancellation')
  cancellation(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<EventCancellation> {
    return this.progress.loadProgress(principal, id);
  }

  @Get(':id/fairness')
  report(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<FairnessReport> {
    return this.fairness.loadReport(principal, id);
  }
}
