import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { EVENT_STATUS } from '@kataar/shared';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import {
  AddDatesDto,
  ChangeBatchesDto,
  ChangeDateDto,
  ChangeDescriptionDto,
  ChangeEndDto,
  ChangeEventDto,
  ChangeExploreDto,
  ChangeOpeningDto,
  ChangePosterDto,
  ChangeRulesDto,
  ChangeTypeDto,
  ChangeVideoDto,
  PublishEventDto,
  WhichDatesDto,
} from '@/modules/catalog/dto/change-event.dto.js';
import { CreateEventDto } from '@/modules/catalog/dto/create-event.dto.js';
import { PeopleDto } from '@/modules/catalog/dto/event-people.dto.js';
import { VisitDto } from '@/modules/catalog/dto/visit.dto.js';
import { BatchesService } from '@/modules/catalog/services/batches.service.js';
import { CancellationsService } from '@/modules/catalog/services/cancellations.service.js';
import { DetailsService } from '@/modules/catalog/services/details.service.js';
import { EventSalesService } from '@/modules/catalog/services/event-sales.service.js';
import { EventVideosService } from '@/modules/catalog/services/event-videos.service.js';
import { EventsService } from '@/modules/catalog/services/events.service.js';
import { MovesService } from '@/modules/catalog/services/moves.service.js';
import { PeopleService } from '@/modules/catalog/services/people.service.js';

@Controller('v1/events')
@UseGuards(PrincipalGuard)
export class EventsController {
  constructor(
    private readonly events: EventsService,
    private readonly sales: EventSalesService,
    private readonly details: DetailsService,
    private readonly videos: EventVideosService,
    private readonly people: PeopleService,
    private readonly cancellations: CancellationsService,
    private readonly moves: MovesService,
    private readonly batches: BatchesService,
  ) {}

  @Post()
  create(@CurrentPrincipal() principal: Principal, @Body() body: CreateEventDto) {
    return this.events.create(principal, body);
  }

  @Get(':id')
  get(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string) {
    return this.events.get(principal.orgId, id);
  }

  @Put(':id')
  change(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
    @Body() body: ChangeEventDto,
  ) {
    return this.events.change(principal, id, body, dates);
  }

  /** Drafts only. */
  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<void> {
    return this.events.remove(principal, id);
  }

  /** The same event on more dates, as drafts. */
  @Post(':id/dates')
  addDates(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: AddDatesDto,
  ) {
    return this.events.addDates(principal, id, body.dates);
  }

  @Post(':id/publish')
  @HttpCode(200)
  publish(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
    @Body() body?: PublishEventDto,
  ) {
    return this.sales.publish(principal, id, body?.version, dates);
  }

  @Post(':id/close')
  @HttpCode(200)
  close(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
  ) {
    return this.sales.setSales(principal, id, EVENT_STATUS.CLOSED, dates);
  }

  @Post(':id/reopen')
  @HttpCode(200)
  reopen(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
  ) {
    return this.sales.setSales(principal, id, EVENT_STATUS.ON_SALE, dates);
  }

  /** For good, and only this one date of a series. The refunds go on in the background: `GET :id/cancellation` tells how far they are. */
  @Post(':id/cancel')
  @HttpCode(202)
  cancel(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string) {
    return this.cancellations.cancel(principal, id);
  }

  /** Of what is on sale. Everybody with a ticket is written to, and can give it back. */
  @Put(':id/date')
  changeDate(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: ChangeDateDto,
  ) {
    return this.moves.move(principal, id, body);
  }

  /** Until sales have opened. */
  @Put(':id/opening')
  changeOpening(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
    @Body() body: ChangeOpeningDto,
  ) {
    return this.sales.changeOpening(principal, id, body, dates);
  }

  /** Those that have not opened. */
  @Put(':id/batches')
  changeBatches(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: ChangeBatchesDto,
  ) {
    return this.batches.change(principal, id, body);
  }

  /** Says when it ends, or that what the form has guessed is right. */
  @Put(':id/end')
  changeEnd(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
    @Body() body: ChangeEndDto,
  ) {
    return this.details.changeEnd(principal, id, body, dates);
  }

  /** At any time, unlike the rest of an event: nobody bought a ticket at a wording. */
  @Put(':id/description')
  describe(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
    @Body() body: ChangeDescriptionDto,
  ) {
    return this.details.changeDescription(principal, id, body.description, dates);
  }

  @Put(':id/poster')
  changePoster(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
    @Body() body: ChangePosterDto,
  ) {
    return this.details.changePoster(principal, id, body.pictureId, dates);
  }

  @Put(':id/video')
  changeVideo(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
    @Body() body: ChangeVideoDto,
  ) {
    return this.videos.change(principal, id, body, dates);
  }

  /** Who is on stage and who pays for it, as one whole list each. */
  @Put(':id/people')
  changePeople(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
    @Body() body: PeopleDto,
  ) {
    return this.people.change(principal, id, body, dates);
  }

  @Put(':id/explore')
  changeExplore(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
    @Body() body: ChangeExploreDto,
  ) {
    return this.details.changeExplore(principal, id, body.onExplore, dates);
  }

  /** At any time too: it moves the event to another list and changes nothing that somebody bought. */
  @Put(':id/type')
  changeType(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
    @Body() body: ChangeTypeDto,
  ) {
    return this.details.changeType(principal, id, body, dates);
  }

  /** Age, languages and terms. Also at any time: a mistake in them has to be put right before people stand at the gate. */
  @Put(':id/rules')
  changeRules(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
    @Body() body: ChangeRulesDto,
  ) {
    return this.details.changeRules(principal, id, body, dates);
  }

  /** How hard it is, what to bring, opening hours. Also at any time, and only what is sent. */
  @Put(':id/visit')
  changeVisit(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() { dates }: WhichDatesDto,
    @Body() body: VisitDto,
  ) {
    return this.details.changeVisit(principal, id, body, dates);
  }
}
