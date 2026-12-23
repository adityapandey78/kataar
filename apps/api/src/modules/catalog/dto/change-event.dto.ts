import { IsBoolean, IsOptional, IsString, Length, ValidateIf } from 'class-validator';
import { MAX_EVENT_DESCRIPTION } from '@kataar/shared';
import { IsMoment } from '@/common/validation/is-moment.js';
import { Trim } from '@/common/validation/trim.js';
import { CreateEventDto } from '@/modules/catalog/dto/create-event.dto.js';

export class PublishEventDto {
  /** The `version` of the event as it was seen. Left out: whatever is saved now. */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  version?: string;
}

export class ChangeDescriptionDto {
  /** Null takes it away. */
  @ValidateIf((body: ChangeDescriptionDto) => body.description !== null)
  @Trim()
  @IsString()
  @Length(1, MAX_EVENT_DESCRIPTION)
  description!: string | null;
}

export class ChangeOpeningDto {
  /** Null: at once. */
  @ValidateIf((body: ChangeOpeningDto) => body.salesOpenAt !== null)
  @IsMoment()
  salesOpenAt!: string | null;

  @IsBoolean()
  waitingRoom!: boolean;
}

export class ChangeEventDto extends CreateEventDto {
  /** The `version` of the event that is replaced. Left out: whatever is saved now. */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  version?: string;
}
