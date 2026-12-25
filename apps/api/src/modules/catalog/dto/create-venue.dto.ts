import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsTimeZone,
  Length,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  MAP_EDGE,
  MAX_ADDRESS,
  MAX_CITY,
  MAX_SECTION_NAME,
  MAX_SECTIONS,
  MAX_STAGE_LABEL,
  MAX_VENUE_NAME,
  SECTION_KIND,
  SECTION_KINDS,
  type SectionKind,
  STAGE_SHAPES,
  type StageShape,
} from '@kataar/shared';
import { Trim } from '@/common/validation/trim.js';
import { CoordinatesDto } from '@/modules/catalog/dto/change-place.dto.js';

// Shape and size limits only. Business rules (duplicates, seats per row, venue size) live in domain/seat-layout.ts.

export class RowDto {
  @Trim()
  @IsString()
  @Length(1, 8)
  label!: string;

  @IsInt()
  seats!: number;
}

class MapPointDto {
  @IsNumber()
  @Min(-MAP_EDGE)
  @Max(MAP_EDGE)
  x!: number;

  @IsNumber()
  @Min(-MAP_EDGE)
  @Max(MAP_EDGE)
  y!: number;
}

export class PlacementDto extends MapPointDto {
  @IsNumber()
  @Min(-360)
  @Max(360)
  rotation!: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(MAP_EDGE)
  curveRadius?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(MAP_EDGE)
  width?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(MAP_EDGE)
  depth?: number;
}

export class StageDto extends MapPointDto {
  @Trim()
  @IsString()
  @Length(1, MAX_STAGE_LABEL)
  label!: string;

  @IsIn(STAGE_SHAPES)
  shape!: StageShape;

  @IsNumber()
  @Min(1)
  @Max(MAP_EDGE)
  width!: number;

  @IsNumber()
  @Min(1)
  @Max(MAP_EDGE)
  depth!: number;
}

export class SectionDto {
  @Trim()
  @IsString()
  @Length(1, MAX_SECTION_NAME)
  name!: string;

  @IsIn(SECTION_KINDS)
  kind!: SectionKind;

  @ValidateIf((section: SectionDto) => section.kind === SECTION_KIND.RESERVED)
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => RowDto)
  rows?: RowDto[];

  @ValidateIf((section: SectionDto) => section.kind === SECTION_KIND.GENERAL_ADMISSION)
  @IsInt()
  capacity?: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PlacementDto)
  placement?: PlacementDto;
}

export class CreateVenueDto {
  @Trim()
  @IsString()
  @Length(1, MAX_VENUE_NAME)
  name!: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_CITY)
  city?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_ADDRESS)
  address?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CoordinatesDto)
  coordinates?: CoordinatesDto;

  @IsTimeZone()
  timezone!: string;

  @IsArray()
  @ArrayMaxSize(MAX_SECTIONS)
  @ValidateNested({ each: true })
  @Type(() => SectionDto)
  sections!: SectionDto[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => StageDto)
  stage?: StageDto;
}
