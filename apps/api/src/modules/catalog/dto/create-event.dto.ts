import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateNested,
} from 'class-validator';
import { Trim } from '../../../common/validation/trim.js';

// Shape and size limits only. Business rules (pricing every section, currencies, settings ranges) live in domain/event-rules.ts.

export class TicketTypeDto {
  @Trim()
  @IsString()
  @Length(1, 80)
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
}

export class CreateEventDto {
  @IsUUID('all')
  venueId!: string;

  @Trim()
  @IsString()
  @Length(1, 160)
  name!: string;

  @IsISO8601({ strict: true, strictSeparator: true })
  startsAt!: string;

  @IsOptional()
  @IsInt()
  holdTtlSeconds?: number;

  @IsOptional()
  @IsInt()
  maxTicketsPerHold?: number;

  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => TicketTypeDto)
  ticketTypes!: TicketTypeDto[];
}
