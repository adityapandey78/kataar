import { IsOptional, IsUUID, Matches } from 'class-validator';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Days in India, both included. */
export class ReportQueryDto {
  @Matches(DAY, { message: 'from must be a date like 2027-01-31' })
  from!: string;

  @Matches(DAY, { message: 'to must be a date like 2027-01-31' })
  to!: string;

  @IsOptional()
  @IsUUID()
  eventId?: string;
}

export class TillQueryDto {
  /** A day in India. Left out: today. */
  @IsOptional()
  @Matches(DAY, { message: 'day must be a date like 2027-01-31' })
  day?: string;

  @IsOptional()
  @IsUUID()
  eventId?: string;
}
