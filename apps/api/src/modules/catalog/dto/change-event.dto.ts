import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  DATE_SCOPES,
  type DateScope,
  EVENT_TYPES,
  type EventType,
  type Language,
  LANGUAGES,
  MAX_AGE,
  MAX_BATCHES,
  MAX_EVENT_DESCRIPTION,
  MAX_LANGUAGES,
  MAX_SERIES_DATES,
  MAX_SUGGESTED_TYPE,
  MAX_TERMS,
  MAX_TICKET_NAME,
  MAX_VIDEO_WORDS,
  MIN_AGE,
} from '@kataar/shared';
import { IsMoment } from '@/common/validation/is-moment.js';
import { Trim } from '@/common/validation/trim.js';
import { BatchDto, EventDateDto, EventDto } from '@/modules/catalog/dto/create-event.dto.js';

export class WhichDatesDto {
  /** The same for every date of the series that is still to come and that it fits. Left out: this one alone. */
  @IsOptional()
  @IsIn(DATE_SCOPES)
  dates?: DateScope;
}

export class AddDatesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SERIES_DATES - 1)
  @ValidateNested({ each: true })
  @Type(() => EventDateDto)
  dates!: EventDateDto[];
}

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

export class ChangeVideoDto {
  /** Null takes it off. */
  @ValidateIf((body: ChangeVideoDto) => body.videoId !== null)
  @IsUUID('all')
  videoId!: string | null;

  /** What is said in it. Null: nothing, or nobody wrote it down. */
  @ValidateIf((body: ChangeVideoDto) => body.words !== null)
  @Trim()
  @IsString()
  @Length(1, MAX_VIDEO_WORDS)
  words!: string | null;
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

/** Not the venue: other seats would be other tickets. */
export class ChangeDateDto {
  @IsMoment()
  startsAt!: string;

  /** Left out: as long after the start as before. */
  @ValidateIf((_, value) => value !== undefined)
  @IsMoment()
  endsAt?: string;

  /** Left out: as long before the start as before. Null: no longer said. */
  @IsOptional()
  @IsMoment()
  doorsAt?: string | null;

  /** The `version` of the event as it was seen. Left out: whatever is saved now. */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  version?: string;
}

export class ChangeOpeningDto {
  /** Null: at once. */
  @ValidateIf((body: ChangeOpeningDto) => body.salesOpenAt !== null)
  @IsMoment()
  salesOpenAt!: string | null;

  @IsBoolean()
  waitingRoom!: boolean;
}

export class ChangedBatchDto extends BatchDto {
  /** Ends a batch that is on sale at this moment, whatever `endsAt` says. */
  @IsOptional()
  @IsBoolean()
  endsNow?: boolean;
}

export class ChangeBatchesDto {
  /** The name of the ticket whose batches these are. */
  @Trim()
  @IsString()
  @Length(1, MAX_TICKET_NAME)
  ticketType!: string;

  /** All of them. What of each can change is its `mayChange` in the figures. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_BATCHES)
  @ValidateNested({ each: true })
  @Type(() => ChangedBatchDto)
  batches!: ChangedBatchDto[];

  /** The `version` of the event as it was seen. Left out: whatever is saved now. */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  version?: string;
}

export class ChangeEventDto extends EventDto {
  /** The `version` of the event that is replaced. Left out: whatever is saved now. */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  version?: string;
}
