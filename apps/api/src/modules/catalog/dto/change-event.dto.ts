import { IsOptional, IsString, Length } from 'class-validator';
import { CreateEventDto } from '@/modules/catalog/dto/create-event.dto.js';

export class PublishEventDto {
  /** The `version` of the event as it was seen. Left out: whatever is saved now. */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  version?: string;
}

export class ChangeEventDto extends CreateEventDto {
  /** The `version` of the event that is replaced. Left out: whatever is saved now. */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  version?: string;
}
