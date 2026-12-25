import { IsIn, IsInt, Max, Min } from 'class-validator';
import { MAX_VIDEO_BYTES, VIDEO_TYPES, type VideoType } from '@kataar/shared';

export class NewVideoDto {
  @IsIn(VIDEO_TYPES)
  type!: VideoType;

  /** Of the file, exactly: the address it is sent to takes no other size. */
  @IsInt()
  @Min(1)
  @Max(MAX_VIDEO_BYTES)
  bytes!: number;
}
