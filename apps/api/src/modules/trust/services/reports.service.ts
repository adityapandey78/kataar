import { normalizeIP } from '@better-auth/core/utils/ip';
import { HttpException, Inject, Injectable } from '@nestjs/common';
import { subHours } from 'date-fns';
import { and, asc, eq, gt, isNull } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { HOUR_SECONDS } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK } from '@/common/clock/clock.js';
import { MAIL_KIND } from '@/common/constants/mails.js';
import type { ReportAnswer } from '@/common/constants/trust.js';
import { oneRow } from '@/common/db/db.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { lockUntilCommit } from '@/common/db/lock-until-commit.js';
import { eventReports } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { countRequest, tooManyRequests } from '@/common/http/rate-limit.js';
import { queueMail } from '@/common/mail/queue-mail.js';
import type { Clock } from '@/common/types/clock.js';
import { ENV, type Env } from '@/config/env.js';
import type { ReportEventDto } from '@/modules/trust/dto/report-event.dto.js';

/** From one address. */
const MAX_REPORTS_PER_HOUR = 5;
/** Of one event for one reason in an hour, whoever sends them. All of them are kept, and the first ones say enough. */
const MAX_MAILS_PER_HOUR = 5;

/** What people tell us about events. Its organizer never sees any of it. */
@Injectable()
export class ReportsService {
  constructor(
    private readonly tenantDb: TenantDb,
    @Inject(VALKEY) private readonly valkey: Redis,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async add(
    orgId: string,
    eventId: string,
    { reason, details, email }: ReportEventDto,
    address: string,
  ): Promise<void> {
    const limit = this.env.RATE_LIMIT_PER_MINUTE === 0 ? 0 : MAX_REPORTS_PER_HOUR;
    const wait = await countRequest(
      this.valkey,
      `ratelimit:report:${normalizeIP(address)}`,
      limit,
      HOUR_SECONDS,
    );
    if (wait > 0) {
      throw new HttpException(
        tooManyRequests(
          `You have sent several reports in a short time. Try again in an hour, or write to ${this.env.SUPPORT_EMAIL}.`,
        ),
        429,
      );
    }

    const now = this.clock.now();
    await this.tenantDb.withTenant(orgId, async (tx) => {
      await lockUntilCommit(tx, eventId);
      const before = await tx.$count(
        eventReports,
        and(
          eq(eventReports.eventId, eventId),
          eq(eventReports.reason, reason),
          gt(eventReports.createdAt, subHours(now, 1)),
        ),
      );
      const { id } = oneRow(
        await tx
          .insert(eventReports)
          .values({ orgId, eventId, reason, details, email, createdAt: now })
          .returning({ id: eventReports.id }),
      );
      if (before < MAX_MAILS_PER_HOUR) {
        await queueMail(tx, now, { kind: MAIL_KIND.KATAAR_REPORT, orgId, eventId, reportId: id });
      }
    });
  }

  open(): Promise<(typeof eventReports.$inferSelect)[]> {
    return this.tenantDb.asOperator((tx) =>
      tx
        .select()
        .from(eventReports)
        .where(isNull(eventReports.answer))
        .orderBy(asc(eventReports.createdAt)),
    );
  }

  /** Settles a report, and tells whoever wanted to hear. Its first answer stands. */
  async answer(reportId: string, answer: ReportAnswer, text: string | null): Promise<void> {
    const report = firstOrNotFound(
      await this.tenantDb.asOperator((tx) =>
        tx.select().from(eventReports).where(eq(eventReports.id, reportId)),
      ),
      'Report',
    );
    const { orgId, eventId, email } = report;
    const now = this.clock.now();
    await this.tenantDb.withTenant(orgId, async (tx) => {
      const [settled] = await tx
        .update(eventReports)
        .set({ answer, answerText: text, answeredAt: now })
        .where(and(eq(eventReports.id, reportId), isNull(eventReports.answer)))
        .returning({ id: eventReports.id });
      if (settled && email) {
        await queueMail(tx, now, { kind: MAIL_KIND.REPORT_ANSWERED, orgId, eventId, reportId });
      }
    });
  }
}
