import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNotNull } from 'drizzle-orm';
import {
  type AccountView,
  DEFAULT_PREFERENCES,
  isOrgRole,
  type Membership,
  type Preferences,
  ROLE_PERMISSIONS,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { DB } from '@/common/db/db.js';
import { account, member, organization, userPreferences } from '@/common/db/schema/index.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db } from '@/common/types/db.js';
import type { SignedIn } from '@/common/types/principal.js';

@Injectable()
export class AccountService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async view({ userId, name, email, activeOrgId }: SignedIn): Promise<AccountView> {
    const [organizations, preferences, hasPassword] = await Promise.all([
      this.loadMemberships(userId),
      this.loadPreferences(userId),
      this.hasPassword(userId),
    ]);
    // Not in the list when they have been removed since choosing it.
    const active = organizations.find(({ id }) => id === activeOrgId);
    return {
      user: { id: userId, name, email },
      hasPassword,
      preferences,
      organizations,
      active: active ? { ...active, permissions: ROLE_PERMISSIONS[active.role] } : null,
    };
  }

  async savePreferences(
    userId: string,
    { theme, hourCycle, timezone }: Preferences,
  ): Promise<Preferences> {
    const saved = { theme, hourCycle, timezone };
    await this.db
      .insert(userPreferences)
      .values({ userId, ...saved })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: { ...saved, updatedAt: this.clock.now() },
      });
    return saved;
  }

  private async loadMemberships(userId: string): Promise<Membership[]> {
    const rows = await this.db
      .select({
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        role: member.role,
      })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .where(eq(member.userId, userId))
      .orderBy(asc(member.createdAt));
    // PrincipalGuard refuses a role we do not know, so offering that organization would lead nowhere.
    return rows.flatMap(({ role, ...org }) => (isOrgRole(role) ? { ...org, role } : []));
  }

  private async loadPreferences(userId: string): Promise<Preferences> {
    const [saved] = await this.db
      .select({
        theme: userPreferences.theme,
        hourCycle: userPreferences.hourCycle,
        timezone: userPreferences.timezone,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    return saved ?? DEFAULT_PREFERENCES;
  }

  private async hasPassword(userId: string): Promise<boolean> {
    const found = await this.db
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, userId), isNotNull(account.password)))
      .limit(1);
    return found.length > 0;
  }
}
