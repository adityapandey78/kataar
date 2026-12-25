import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DB } from '@/common/db/db.js';
import { organization } from '@/common/db/schema/index.js';
import type { Db } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';

@Controller('v1/me')
@UseGuards(PrincipalGuard)
export class MeController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get()
  async me(@CurrentPrincipal() principal: Principal) {
    const [org] = await this.db
      .select({ id: organization.id, name: organization.name, slug: organization.slug })
      .from(organization)
      .where(eq(organization.id, principal.orgId))
      .limit(1);
    return { principal, organization: org ?? null };
  }
}
