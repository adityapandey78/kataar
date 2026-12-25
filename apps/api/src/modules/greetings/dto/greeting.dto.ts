import { IsBoolean, IsString, IsUUID, Length, ValidateIf } from 'class-validator';
import { MAX_VIDEO_WORDS } from '@kataar/shared';
import { Trim } from '@/common/validation/trim.js';

export class AskGreetingDto {
  /** The `id` of one of the event's `performers`. Whoever leaves that list takes the greeting along. */
  @IsUUID('all')
  performerId!: string;
}

export class ChangeGreetingDto {
  /** Whether buyers see it. */
  @IsBoolean()
  shown!: boolean;

  /** On every date of the series. On an event with one date it changes nothing. */
  @IsBoolean()
  onAllDates!: boolean;

  /** What is said in it. Null: nothing, or nobody wrote it down. */
  @ValidateIf((body: ChangeGreetingDto) => body.words !== null)
  @Trim()
  @IsString()
  @Length(1, MAX_VIDEO_WORDS)
  words!: string | null;
}
