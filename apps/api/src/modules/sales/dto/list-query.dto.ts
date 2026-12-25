import { IsIn, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import {
  EVENT_GROUPINGS,
  type GroupEventsBy,
  ORDER_STATUSES,
  type OrderStatus,
  QUERY_FLAGS,
  type QueryFlag,
  SHOW_LIST,
  SHOW_LISTS,
  type ShowListName,
} from '@kataar/shared';
import { PageDto } from '@/common/dto/page.dto.js';
import { PeriodPageDto } from '@/common/dto/period-page.dto.js';

export class ShowsQueryDto extends PageDto {
  @IsOptional()
  @IsIn(SHOW_LISTS)
  when: ShowListName = SHOW_LIST.UPCOMING;

  /** One row for all dates of a series that are on this list. Left out: one for each date. */
  @IsOptional()
  @IsIn(EVENT_GROUPINGS)
  group?: GroupEventsBy;
}

export class OrdersQueryDto extends PeriodPageDto {
  @IsOptional()
  @IsUUID()
  eventId?: string;

  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: OrderStatus;

  /** `true` lists only orders whose money the provider would not send back. */
  @IsOptional()
  @IsIn(QUERY_FLAGS)
  refundRefused?: QueryFlag;

  /** Part of an email address, or an order's reference. */
  @IsOptional()
  @IsString()
  @Length(2, 254)
  q?: string;
}
