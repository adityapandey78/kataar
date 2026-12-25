import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsOptional, IsUUID, Min, ValidateNested } from 'class-validator';

// Shape and size limits only. Hold rules (ticket limit, duplicates) live in domain/hold-request.ts.

export class GeneralAdmissionLineDto {
  @IsUUID('all')
  sectionId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;
}

export class PlaceHoldDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  seatIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => GeneralAdmissionLineDto)
  generalAdmission?: GeneralAdmissionLineDto[];

  /** The buyer had been on Explore. Only counted. */
  @IsOptional()
  @IsBoolean()
  fromExplore?: boolean;
}
