import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min, ValidateIf } from 'class-validator';
import { EVENT_TYPES, type EventType, type Language, LANGUAGES, MAX_AGE, MAX_EVENT_DESCRIPTION, MAX_LANGUAGES, MAX_SUGGESTED_TYPE, MAX_TERMS, MIN_AGE } from '@kataar/shared';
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

export class ChangePosterDto {
  /** Null: the drawn poster again. */
  @ValidateIf((body: ChangePosterDto) => body.pictureId !== null)
  @IsUUID('all')
  pictureId!: string | null;
}

export class ChangeExploreDto {
  @IsBoolean()
  onExplore!: boolean;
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

export class ChangeRulesDto {
  /** Null: all ages. */
  @ValidateIf((body: ChangeRulesDto) => body.minAge !== null)
  @IsInt()
  @Min(MIN_AGE)
  @Max(MAX_AGE)
  minAge!: number | null;

  /** Somebody has said that everybody may come. */
  @IsOptional()
  @IsBoolean()
  allAges?: boolean;

  @IsArray()
  @ArrayMaxSize(MAX_LANGUAGES)
  @ArrayUnique()
  @IsIn(LANGUAGES, { each: true })
  languages!: Language[];

  @ValidateIf((body: ChangeRulesDto) => body.terms !== null)
  @Trim()
  @IsString()
  @Length(1, MAX_TERMS)
  terms!: string | null;
}

export class ChangeEndDto {
  @IsMoment()
  endsAt!: string;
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
