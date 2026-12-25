import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  DELIVERY_STATES,
  type DeliveryState,
  MAX_WEBHOOK_URL,
  WEBHOOK_EVENTS,
  type WebhookEvent,
} from '@kataar/shared';
import { PageDto } from '@/common/dto/page.dto.js';

const given = (_: object, value: unknown) => value !== undefined;

export class CreateWebhookDto {
  @IsString()
  @MaxLength(MAX_WEBHOOK_URL)
  url!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsIn(WEBHOOK_EVENTS, { each: true })
  events!: WebhookEvent[];
}

export class UpdateWebhookDto {
  @ValidateIf(given)
  @IsString()
  @MaxLength(MAX_WEBHOOK_URL)
  url?: string;

  @ValidateIf(given)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsIn(WEBHOOK_EVENTS, { each: true })
  events?: WebhookEvent[];

  @ValidateIf(given)
  @IsBoolean()
  enabled?: boolean;
}

export class DeliveriesQueryDto extends PageDto {
  @IsOptional()
  @IsIn(DELIVERY_STATES)
  state?: DeliveryState;
}
