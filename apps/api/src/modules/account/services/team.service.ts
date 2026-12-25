import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gt } from 'drizzle-orm';
import { isOrgRole, PERMISSION, type TeamView } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { DB } from '@/common/db/db.js';
import { invitation, member, user } from '@/common/db/schema/index.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';

@Injectable()
export class TeamService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** These tables belong to the auth library and have no row-level security, so both queries name the organization. */
  // ponytail: no paging; the library caps an organization at 100 members and 100 open invitations.
  async view(principal: Principal): Promise<TeamView> {
    assertCan(principal, PERMISSION.TEAM_MANAGE);
    const { orgId } = principal;
    const [members, invitations] = await Promise.all([
      this.db
        .select({
          id: member.id,
          userId: member.userId,
          name: user.name,
          email: user.email,
          role: member.role,
          joinedAt: member.createdAt,
        })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(eq(member.organizationId, orgId))
        .orderBy(asc(member.createdAt)),
      this.db
        .select({
          id: invitation.id,
          email: invitation.email,
          role: invitation.role,
          expiresAt: invitation.expiresAt,
        })
        .from(invitation)
        .where(
          and(
            eq(invitation.organizationId, orgId),
            eq(invitation.status, 'pending'),
            gt(invitation.expiresAt, this.clock.now()),
          ),
        )
        .orderBy(asc(invitation.createdAt)),
    ]);
    return {
      members: members.flatMap(withKnownRole),
      invitations: invitations.flatMap(withKnownRole),
    };
  }
}

const withKnownRole = <Row extends { role: string | null }>({ role, ...row }: Row) =>
  role !== null && isOrgRole(role) ? [{ ...row, role }] : [];
