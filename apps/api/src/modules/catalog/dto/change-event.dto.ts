import { IsBoolean, IsIn, IsOptional, IsString, Length, ValidateIf } from 'class-validator';
import { EVENT_TYPES, type EventType, MAX_EVENT_DESCRIPTION, MAX_SUGGESTED_TYPE } from '@kataar/shared';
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

export class ChangeTypeDto {
  /** One of the two has to be there. */
  @ValidateIf((body: ChangeTypeDto) => !body.suggestedType)
  @IsIn(EVENT_TYPES)
  type?: EventType;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_SUGGESTED_TYPE)
  suggestedType?: string;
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
