import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateBy,
  ValidateNested,
} from 'class-validator';
import {
  isWebAddress,
  MAX_PERFORMER_NAME,
  MAX_PERFORMER_ROLE,
  MAX_PERFORMERS,
  MAX_SPONSORS,
  MAX_WEB_ADDRESS,
} from '@kataar/shared';
import { Trim } from '@/common/validation/trim.js';

const IsWebAddress = () =>
  ValidateBy({
    name: 'isWebAddress',
    validator: {
      validate: (value: unknown) => typeof value === 'string' && isWebAddress(value),
      defaultMessage: () => '$property must be a full address that starts with https://',
    },
  });

/** Somebody on stage. What the API answered can be sent back, with `pictureId` instead of the picture. */
export class PerformerDto {
  /** Of an entry that this event has already: whatever else belongs to it stays with it. */
  @IsOptional()
  @IsUUID('all')
  id?: string;

  @Trim()
  @IsString()
  @Length(1, MAX_PERFORMER_NAME)
  name!: string;

  /** What they do there. Left out: it does not say. */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_PERFORMER_ROLE)
  role?: string | null;

  /** A picture that was sent and is `ready`. Null: none. Left out: as it is. */
  @IsOptional()
  @IsUUID('all')
  pictureId?: string | null;
}

export class SponsorDto extends PerformerDto {
  /** Their page. Kataar links to it and never opens it. */
  @IsOptional()
  @MaxLength(MAX_WEB_ADDRESS)
  @IsWebAddress()
  link?: string | null;
}

export class PeopleDto {
  /** In the order of the bill. */
  @IsArray()
  @ArrayMaxSize(MAX_PERFORMERS)
  @ValidateNested({ each: true })
  @Type(() => PerformerDto)
  performers!: PerformerDto[];

  @IsArray()
  @ArrayMaxSize(MAX_SPONSORS)
  @ValidateNested({ each: true })
  @Type(() => SponsorDto)
  sponsors!: SponsorDto[];

  /** The `version` of the event as it was seen. Left out: whatever is saved now. */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  version?: string;
}
