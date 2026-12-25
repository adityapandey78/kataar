import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsObject,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { MAX_SECTIONS } from '@kataar/shared';
import { PlacementDto, StageDto } from '@/modules/catalog/dto/create-venue.dto.js';

export class PlacedSectionDto {
  @IsUUID()
  id!: string;

  @IsObject() // alone, @ValidateNested() lets a missing value and an empty list pass
  @ValidateNested()
  @Type(() => PlacementDto)
  placement!: PlacementDto;
}

export class ChangeMapDto {
  @IsArray()
  @ArrayMaxSize(MAX_SECTIONS)
  @ValidateNested({ each: true })
  @Type(() => PlacedSectionDto)
  sections!: PlacedSectionDto[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => StageDto)
  stage?: StageDto;
}
