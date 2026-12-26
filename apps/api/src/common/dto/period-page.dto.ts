import { IsOptional } from 'class-validator';
import { PageDto } from '@/common/dto/page.dto.js';
import { IsMoment } from '@/common/validation/is-moment.js';

/** A period that ends before it starts has nothing in it. */
export class PeriodPageDto extends PageDto {
  /** At this moment or later. */
  @IsOptional()
  @IsMoment()
  from?: string;

  /** Before this moment. */
  @IsOptional()
  @IsMoment()
  to?: string;
}
