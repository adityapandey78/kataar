import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { ORDER_STATUSES, type OrderStatus, SHOW_LISTS, type ShowListName } from '@kataar/shared';

class PageDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;

  /** The id of the last row already seen. */
  @IsOptional()
  @IsUUID()
  cursor?: string;
}

export class ShowsQueryDto extends PageDto {
  @IsOptional()
  @IsIn(SHOW_LISTS)
  when: ShowListName = 'upcoming';
}

export class OrdersQueryDto extends PageDto {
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
