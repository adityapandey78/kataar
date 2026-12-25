import { IsIn, IsOptional, Matches } from 'class-validator';
import { AUDIT_KINDS, type AuditFilter, NOT_SALES } from '@kataar/shared';
import { PeriodPageDto } from '@/common/dto/period-page.dto.js';

export const SYSTEM = 'system';

export class AuditQueryDto extends PeriodPageDto {
  /** The id of a person or an API key, or `system` for what Kataar did by itself. */
  @IsOptional()
  @Matches(/^(system|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i, {
    message: 'actor must be an id or system',
  })
  actor?: string;

  /** Left out: everything. */
  @IsOptional()
  @IsIn([...AUDIT_KINDS, NOT_SALES])
  kind?: AuditFilter;
}
