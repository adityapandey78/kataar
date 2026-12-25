import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { subMilliseconds } from 'date-fns';
import { and, asc, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { uniq } from 'es-toolkit';
import { AUDIT_ACTION, DAY_MS, plural } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { ORGANIZER_CHECK_STATE } from '@/common/constants/trust.js';
import { DB } from '@/common/db/db.js';
import { stillSelling } from '@/common/db/event-times.js';
import {
  auditEvents,
  events,
  organization,
  organizerProfiles,
  venues,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { onOneLine } from '@/common/mail/on-one-line.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db } from '@/common/types/db.js';
import { ENV, type Env } from '@/config/env.js';
import { ModerationService } from '@/modules/catalog/services/moderation.service.js';
import { FiguresService } from '@/modules/discover/services/figures.service.js';
import { GreetingsService } from '@/modules/greetings/services/greetings.service.js';
import { ChecksService } from '@/modules/trust/services/checks.service.js';
import { EventReportsService } from '@/modules/trust/services/event-reports.service.js';
import { OPERATOR_COMMAND } from '@/operator/constants/commands.js';
import { inWords } from '@/operator/helpers/numbers.js';
import type { Command } from '@/operator/types/domain.js';

const FOUR_WEEKS_MS = 28 * DAY_MS;

/**
 * Does what somebody at Kataar has decided. Reached from the command line of our own server and from nowhere else, so whoever can do this can do
 * anything with the database already.
 * ponytail: a command line and no page. A page with its own sign-in when more than one or two people decide.
 */
@Injectable()
export class OperatorService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly tenantDb: TenantDb,
    private readonly checks: ChecksService,
    private readonly reports: EventReportsService,
    private readonly moderation: ModerationService,
    private readonly greetings: GreetingsService,
    private readonly figures: FiguresService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Answers what to print. */
  async run(command: Command): Promise<string> {
    switch (command.name) {
      case OPERATOR_COMMAND.LIST:
        return this.list();
      case OPERATOR_COMMAND.NUMBERS:
        return this.numbers();
      case OPERATOR_COMMAND.APPROVE:
        await this.checks.decide(await this.orgOf(command.store), {
          state: ORGANIZER_CHECK_STATE.APPROVED,
        });
        return `${command.store} is on Explore within a minute.`;
      case OPERATOR_COMMAND.NOT_YET:
        await this.checks.decide(await this.orgOf(command.store), {
          state: ORGANIZER_CHECK_STATE.NOT_YET,
          reason: command.reason,
        });
        return `${command.store} is not on Explore, and has been told why.`;
      case OPERATOR_COMMAND.OFF_EXPLORE:
        await this.moderation.takeOffExplore(command.eventId, command.reason);
        return 'Off Explore within a minute. Its page and its sales go on.';
      case OPERATOR_COMMAND.ON_EXPLORE:
        await this.moderation.putBackOnExplore(command.eventId);
        return 'Kataar no longer keeps it off Explore.';
      case OPERATOR_COMMAND.STOP:
        await this.moderation.stopSales(command.eventId, command.reason);
        return 'Stopped. Everybody with a ticket gets an email. Write to them again within 48 hours: that is what it promises.';
      case OPERATOR_COMMAND.OPEN:
        await this.moderation.liftStop(command.eventId);
        return 'As it was before the stop. Everybody with a ticket hears that it goes ahead.';
      case OPERATOR_COMMAND.TAKE_POSTER:
        await this.moderation.takeDownPoster(command.eventId);
        return 'It has a drawn poster again. No event of theirs can show that picture any more, and its files are deleted in an hour.';
      case OPERATOR_COMMAND.TAKE_PICTURE:
        await this.moderation.takeDownPersonPicture(command.eventId, command.of);
        return 'No event of theirs shows that picture any more, or can choose it again. Its files are deleted in an hour.';
      case OPERATOR_COMMAND.TAKE_VIDEO:
        await this.moderation.takeDownVideo(command.eventId);
        return 'Its video is gone from every event of theirs. Nobody can show it any more, and its files are deleted in an hour.';
      case OPERATOR_COMMAND.TAKE_GREETING:
        await this.greetings.takeDown(command.eventId, command.greetingId);
        return 'That greeting is gone from its event, and its files are deleted in an hour.';
      case OPERATOR_COMMAND.MOVE:
        await this.moderation.changeType(command.eventId, command.type);
        return `It is one of our ${command.type} now.`;
      case OPERATOR_COMMAND.PICK:
        await this.moderation.pick(command.eventId);
        return 'Picked. It stands on the shelf within a minute, as long as it is on Explore and has places, and once its city has four picks.';
      case OPERATOR_COMMAND.UNPICK:
        await this.moderation.unpick(command.eventId);
        return 'No longer picked.';
      case OPERATOR_COMMAND.ANSWER:
        await this.reports.answer(command.reportId, command.answer, command.text);
        return 'Settled. Whoever left an address gets the answer.';
    }
  }

  private async numbers(): Promise<string> {
    const { searches, words, ...figures } = await this.figures.loadSince(
      subMilliseconds(this.clock.now(), FOUR_WEEKS_MS),
    );
    return inWords({
      ...figures,
      searches: { ...searches, missing: searches.missing.map(onOneLine) },
      words: words.map(onOneLine),
    });
  }

  private async list(): Promise<string> {
    const stores = await this.waitingStores();
    const reports = await this.openReports();
    const picks = await this.picks();
    return [
      `Waiting for a check: ${stores.length}`,
      ...stores,
      `\nOpen reports: ${reports.length}`,
      ...reports,
      `\nPicked by Kataar: ${picks.length}`,
      ...picks,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private async waitingStores(): Promise<(string | undefined)[]> {
    const waiting = await this.checks.listWaiting();
    return Promise.all(
      waiting.map(async ({ orgId, askedAt }) => {
        const [found] = await this.tenantDb.withTenant(orgId, (tx) =>
          tx
            .select({
              name: organization.name,
              slug: organization.slug,
              legalName: organizerProfiles.legalName,
              phone: organizerProfiles.phone,
            })
            .from(organization)
            .leftJoin(organizerProfiles, eq(organizerProfiles.orgId, organization.id))
            .where(eq(organization.id, orgId)),
        );
        if (!found) {
          return undefined;
        }
        const { slug, name, legalName, phone } = onOneLine(found);
        const seller = [name, legalName ?? 'has not said who they are', phone].filter(Boolean);
        return `${slug}  ${seller.join(', ')}, since ${askedAt.toISOString()}\n  ${this.env.WEB_URL}/${slug}`;
      }),
    );
  }

  private async openReports(): Promise<(string | undefined)[]> {
    const reports = await this.reports.listOpen();
    return Promise.all(
      reports
        .map(onOneLine)
        .map(async ({ id, orgId, eventId, reason, details, email, createdAt }) => {
          const [found] = await this.tenantDb.withTenant(orgId, (tx) =>
            tx
              .select({ name: events.name, slug: organization.slug })
              .from(events)
              .innerJoin(organization, eq(organization.id, events.orgId))
              .where(eq(events.id, eventId)),
          );
          if (!found) {
            return undefined;
          }
          const event = onOneLine(found);
          return [
            `${id}  ${reason}, ${createdAt.toISOString()}, ${email ?? 'wants no answer'}`,
            `  ${event.name}: ${this.env.WEB_URL}/${event.slug}/events/${eventId}`,
            details && `  ${details}`,
          ]
            .filter(Boolean)
            .join('\n');
        }),
    );
  }

  /** Each series once, with the last thing done to it since. An organizer can change what somebody liked, and only whoever looks again notices. */
  private async picks(): Promise<string[]> {
    const dates = await this.tenantDb.asPublic((tx) =>
      tx
        .select({
          id: events.id,
          orgId: events.orgId,
          seriesId: events.seriesId,
          name: events.name,
          city: venues.city,
          store: organization.name,
          slug: organization.slug,
        })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .innerJoin(organization, eq(organization.id, events.orgId))
        .where(and(isNotNull(events.pickedAt), stillSelling(this.clock.now())))
        .orderBy(asc(events.startsAt), asc(events.id)),
    );
    const datesOfSeries = Map.groupBy(dates.map(onOneLine), ({ id, seriesId }) => seriesId ?? id);
    return Promise.all(
      [...datesOfSeries.values()].map(async (itsDates) => {
        const { id, orgId, name, store, slug } = itsDates[0]!;
        const cities = uniq(itsDates.map(({ city }) => city ?? 'no city')).join(' and ');
        const change = await this.lastChangeOf(orgId, itsDates);
        return `${id}  ${name}, ${cities}, ${plural(itsDates.length, 'date')}, by ${store}\n  ${this.env.WEB_URL}/${slug}/events/${id}\n  ${change}`;
      }),
    );
  }

  private async lastChangeOf(orgId: string, dates: { id: string }[]): Promise<string> {
    const [last] = await this.tenantDb.withTenant(orgId, (tx) =>
      tx
        .select({ action: auditEvents.action, at: auditEvents.createdAt })
        .from(auditEvents)
        .where(
          inArray(
            auditEvents.targetId,
            dates.map(({ id }) => id),
          ),
        )
        .orderBy(desc(auditEvents.id))
        .limit(1),
    );
    return !last || last.action === AUDIT_ACTION.EVENT_PICKED
      ? 'Not changed since'
      : `Changed since: ${last.action}, ${last.at.toISOString()}`;
  }

  private async orgOf(slug: string): Promise<string> {
    const [store] = await this.db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.slug, slug));
    if (!store) {
      throw new NotFoundException(`No store has the address ${this.env.WEB_URL}/${slug}`);
    }
    return store.id;
  }
}
