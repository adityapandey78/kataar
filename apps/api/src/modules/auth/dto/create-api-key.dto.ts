import { IsString, Length } from 'class-validator';
import { MAX_API_KEY_NAME } from '@kataar/shared';

export class CreateApiKeyDto {
  @IsString()
  @Length(1, MAX_API_KEY_NAME)
  name!: string;
}
