import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsString, IsTimeZone, Length, ValidateIf, ValidateNested } from 'class-validator';
import { Trim } from '../../../common/validation/trim.js';

// Shape and size limits only. Business rules (duplicates, seats per row, venue size) live in domain/seat-layout.ts.

export class RowDto {
  @Trim()
  @IsString()
  @Length(1, 8)
  label!: string;

  @IsInt()
  seats!: number;
}

export class SectionDto {
  @Trim()
  @IsString()
  @Length(1, 80)
  name!: string;

  @IsIn(['reserved', 'general_admission'])
  kind!: 'reserved' | 'general_admission';

  @ValidateIf((section: SectionDto) => section.kind === 'reserved')
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => RowDto)
  rows?: RowDto[];

  @ValidateIf((section: SectionDto) => section.kind === 'general_admission')
  @IsInt()
  capacity?: number;
}

export class CreateVenueDto {
  @Trim()
  @IsString()
  @Length(1, 120)
  name!: string;

  @IsTimeZone()
  timezone!: string;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SectionDto)
  sections!: SectionDto[];
}
