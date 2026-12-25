import { IsIn, IsInt, Max, Min } from 'class-validator';
import { MAX_PICTURE_BYTES, PICTURE_TYPES, type PictureType } from '@kataar/shared';

export class NewPictureDto {
  @IsIn(PICTURE_TYPES)
  type!: PictureType;

  /** Of the file, exactly: the address it is sent to takes no other size. */
  @IsInt()
  @Min(1)
  @Max(MAX_PICTURE_BYTES)
  bytes!: number;
}
