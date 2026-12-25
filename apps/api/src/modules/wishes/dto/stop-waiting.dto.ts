import { IsUUID } from 'class-validator';

export class StopWaitingDto {
  /** In the body and not in the address, which is written into logs. */
  @IsUUID()
  code!: string;
}
