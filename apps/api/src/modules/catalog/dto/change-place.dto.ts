import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNumber,
  IsObject,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  type Coordinates,
  MAX_ADDRESS,
  MAX_GATE_NAME,
  MAX_GATE_NOTE,
  MAX_GATES,
  MAX_SECTIONS,
} from '@kataar/shared';
import { Trim } from '@/common/validation/trim.js';

// Null says "there is none". Something left out is refused, because everything here replaces what was there.

export class CoordinatesDto implements Coordinates {
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;
}

export class GateDto {
  @Trim()
  @IsString()
  @Length(1, MAX_GATE_NAME)
  name!: string;

  @ValidateIf((gate: GateDto) => gate.coordinates !== null)
  @IsObject()
  @ValidateNested()
  @Type(() => CoordinatesDto)
  coordinates!: CoordinatesDto | null;

  @ValidateIf((gate: GateDto) => gate.note !== null)
  @Trim()
  @IsString()
  @Length(1, MAX_GATE_NOTE)
  note!: string | null;

  /** Whose tickets say "Enter by" this gate. */
  @IsArray()
  @ArrayMaxSize(MAX_SECTIONS)
  @IsUUID('all', { each: true })
  sectionIds!: string[];
}

export class ChangePlaceDto {
  @ValidateIf((place: ChangePlaceDto) => place.address !== null)
  @Trim()
  @IsString()
  @Length(1, MAX_ADDRESS)
  address!: string | null;

  @ValidateIf((place: ChangePlaceDto) => place.coordinates !== null)
  @IsObject()
  @ValidateNested()
  @Type(() => CoordinatesDto)
  coordinates!: CoordinatesDto | null;

  @IsArray()
  @ArrayMaxSize(MAX_GATES)
  @ValidateNested({ each: true })
  @Type(() => GateDto)
  gates!: GateDto[];
}
