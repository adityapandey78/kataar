import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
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
  ValidateNested,
} from 'class-validator';
import {
  EVENT_CATEGORIES,
  EVENT_TYPES,
  type EventCategory,
  type EventType,
  type Language,
  LANGUAGES,
  MAX_AGE,
  MAX_BATCHES,
  MAX_EVENT_DESCRIPTION,
  MAX_EVENT_NAME,
  MAX_LANGUAGES,
  MAX_PERFORMERS,
  MAX_SECTIONS,
  MAX_SERIES_DATES,
  MAX_SPONSORS,
  MAX_SUGGESTED_TYPE,
  MAX_TERMS,
  MAX_TICKET_NAME,
  MAX_TICKET_TYPES,
  MAX_VENUE_CAPACITY,
  MAX_VIDEO_WORDS,
  MIN_AGE,
} from '@kataar/shared';
import { IsMoment } from '@/common/validation/is-moment.js';
import { Trim } from '@/common/validation/trim.js';
import { PerformerDto, SponsorDto } from '@/modules/catalog/dto/event-people.dto.js';
import { VisitDto } from '@/modules/catalog/dto/visit.dto.js';

// Shape and size limits only. Business rules (pricing every section, currencies, settings ranges) live in domain (event-sections, event-settings, event-kind).

export class BatchDto {
  @Trim()
  @IsString()
  @Length(1, MAX_TICKET_NAME)
  name!: string;

  @IsInt()
  priceMinor!: number;

  /** Left out: as soon as the one before is over. */
  @IsOptional()
  @IsMoment()
  opensAt?: string | null;

  /** Every batch but the last has an end, a number of tickets or both. */
  @IsOptional()
  @IsMoment()
  endsAt?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_VENUE_CAPACITY)
  quantity?: number | null;
}

export class TicketTypeDto {
  @Trim()
  @IsString()
  @Length(1, MAX_TICKET_NAME)
  name!: string;

  @IsInt()
  priceMinor!: number;

  @IsString()
  @Length(3, 3)
  currency!: string;

  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  sectionIds!: string[];

  /** In the order they sell. The last one has neither end nor number, and its price is `priceMinor`. Left out: all at one price. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_BATCHES)
  @ValidateNested({ each: true })
  @Type(() => BatchDto)
  batches?: BatchDto[];
}

export class SectionLimitDto {
  @IsUUID('all')
  sectionId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_VENUE_CAPACITY)
  places!: number;
}

/** When its sales open is said once for all dates. */
export class EventDateDto {
  @IsMoment()
  startsAt!: string;

  /** This and the two below: null for none, and left out for as far from the start as on the first date. */
  @IsOptional()
  @IsMoment()
  endsAt?: string | null;

  @IsOptional()
  @IsMoment()
  doorsAt?: string | null;

  @IsOptional()
  @IsMoment()
  salesEndAt?: string | null;
}

export class EventDto extends VisitDto {
  @IsUUID('all')
  venueId!: string;

  @Trim()
  @IsString()
  @Length(1, MAX_EVENT_NAME)
  name!: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_EVENT_DESCRIPTION)
  description?: string;

  /** A picture that was sent and is `ready`. Null: a drawn one. Left out of a change: as it is, because older software does not know of it. */
  @IsOptional()
  @IsUUID('all')
  posterId?: string | null;

  @IsOptional()
  @IsUUID('all')
  videoId?: string | null;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_VIDEO_WORDS)
  videoWords?: string | null;

  /** Decides the category. */
  @IsOptional()
  @IsIn(EVENT_TYPES)
  type?: EventType;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_SUGGESTED_TYPE)
  suggestedType?: string;

  /** Only for an event with neither of the two. */
  @IsOptional()
  @IsIn(EVENT_CATEGORIES)
  category?: EventCategory;

  @IsOptional()
  @IsInt()
  @Min(MIN_AGE)
  @Max(MAX_AGE)
  minAge?: number;

  /** Everybody may come, and somebody has said so. Left out, buyers read the same, and the listing check asks. */
  @IsOptional()
  @IsBoolean()
  allAges?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_LANGUAGES)
  @ArrayUnique()
  @IsIn(LANGUAGES, { each: true })
  languages?: Language[];

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_TERMS)
  terms?: string;

  /** Who is on stage, in the order of the bill. Left out of a change: as it is, because older software does not know of it. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PERFORMERS)
  @ValidateNested({ each: true })
  @Type(() => PerformerDto)
  performers?: PerformerDto[];

  /** Left out of a change: as it is. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SPONSORS)
  @ValidateNested({ each: true })
  @Type(() => SponsorDto)
  sponsors?: SponsorDto[];

  @IsMoment()
  startsAt!: string;

  @IsOptional()
  @IsMoment()
  endsAt?: string;

  @IsOptional()
  @IsBoolean()
  endIsGuess?: boolean;

  @IsOptional()
  @IsMoment()
  doorsAt?: string;

  @IsOptional()
  @IsInt()
  holdTtlSeconds?: number;

  @IsOptional()
  @IsInt()
  maxTicketsPerHold?: number;

  /** For all orders of one buyer together. Left out: no limit. */
  @IsOptional()
  @IsInt()
  maxTicketsPerPerson?: number;

  /** Left out: sales open when the event is published. */
  @IsOptional()
  @IsMoment()
  salesOpenAt?: string;

  /** Of online sales. Left out: they end when the event starts. */
  @IsOptional()
  @IsMoment()
  salesEndAt?: string;

  @IsOptional()
  @IsBoolean()
  waitingRoom?: boolean;

  /** Left out: yes for a new event, and as it was for one that is changed. False: only who has the link finds it. */
  @IsOptional()
  @IsBoolean()
  onExplore?: boolean;

  @IsArray()
  @ArrayMaxSize(MAX_TICKET_TYPES)
  @ValidateNested({ each: true })
  @Type(() => TicketTypeDto)
  ticketTypes!: TicketTypeDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SECTIONS)
  @ValidateNested({ each: true })
  @Type(() => SectionLimitDto)
  sectionLimits?: SectionLimitDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SERIES_DATES - 1)
  @ValidateNested({ each: true })
  @Type(() => EventDateDto)
  moreDates?: EventDateDto[];
}

export class CreateEventDto extends EventDto {
  /** One date of a series. This event is then a ticket for all of them. */
  @IsOptional()
  @IsUUID('all')
  passFor?: string;
}
