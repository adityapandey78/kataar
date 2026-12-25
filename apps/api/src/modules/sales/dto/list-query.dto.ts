import { IsIn, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { ORDER_STATUSES, type OrderStatus, SHOW_LISTS, type ShowListName } from '@kataar/shared';
import { PageDto } from '@/common/dto/page.dto.js';
import { PeriodPageDto } from '@/common/dto/period-page.dto.js';

export class ShowsQueryDto extends PageDto {
  @IsOptional()
  @IsIn(SHOW_LISTS)
  when: ShowListName = 'upcoming';

  /** One row for all dates of a series that are on this list. Left out: one for each date. */
  @IsOptional()
  @IsIn(['series'])
  group?: 'series';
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
  @IsIn(['true', 'false'])
  refundRefused?: 'true' | 'false';

  /** Part of an email address, or an order's reference. */
  @IsOptional()
  @IsString()
  @Length(2, 254)
  q?: string;
}
