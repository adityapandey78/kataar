import { describe, expect, it } from 'vitest';
import { PAYOUT_DELAY_DAYS, SHOW_OVER_AFTER_HOURS } from '@kataar/shared';
import {
  assertGuessFits,
  assertNotCancelled,
  assertNotOpened,
  assertNotOver,
  assertOpensInFuture,
  assertPublished,
  assertStillToCome,
  assertTimesFit,
  classify,
  resolveSectionLimits,
  nextStatusOnPublish,
  validateEventSettings,
  validateTicketTypes,
} from '@/modules/catalog/domain/event-rules.js';
import type { EventTimes, TicketTypeSpec } from '@/modules/catalog/types/domain.js';
import { errorCode } from '@test/unit/domain-error.js';

const tt = (
  name: string,
  sectionIds: string[],
  priceMinor = 150_000,
  currency = 'INR',
): TicketTypeSpec => ({
  name,
  priceMinor,
  currency,
  sectionIds,
});

describe('validateTicketTypes', () => {
  const venueSections = ['s-gold', 's-silver', 's-floor'];

  it('accepts ticket types that price every section exactly once', () => {
    expect(() =>
      validateTicketTypes(venueSections, [
        tt('Gold', ['s-gold']),
        tt('Rest', ['s-silver', 's-floor']),
      ]),
    ).not.toThrow();
  });

  it.each([
    ['no ticket types', [], 'event.no_ticket_types'],
    ['a section left unpriced', [tt('Gold', ['s-gold', 's-silver'])], 'event.section_unassigned'],
    [
      'a section priced twice',
      [tt('A', venueSections), tt('B', ['s-gold'])],
      'event.section_assigned_twice',
    ],
    [
      'a section from another venue',
      [tt('A', [...venueSections, 's-elsewhere'])],
      'event.unknown_section',
    ],
    [
      'a ticket type without sections',
      [tt('A', venueSections), tt('Empty', [])],
      'event.ticket_type_without_sections',
    ],
    [
      'duplicate ticket type names',
      [tt('Gold', ['s-gold']), tt('gold ', ['s-silver', 's-floor'])],
      'event.duplicate_ticket_type',
    ],
    ['a negative price', [tt('A', venueSections, -1)], 'event.invalid_price'],
    ['a fractional price', [tt('A', venueSections, 10.5)], 'event.invalid_price'],
    [
      'an unsafe integer price',
      [tt('A', venueSections, Number.MAX_SAFE_INTEGER + 2)],
      'event.invalid_price',
    ],
    ['a lowercase currency', [tt('A', venueSections, 100, 'inr')], 'event.invalid_currency'],
    [
      'mixed currencies',
      [tt('A', ['s-gold'], 100, 'INR'), tt('B', ['s-silver', 's-floor'], 100, 'USD')],
      'event.mixed_currencies',
    ],
  ] as [string, TicketTypeSpec[], string][])('rejects %s', (_case, ticketTypes, code) => {
    expect(errorCode(() => validateTicketTypes(venueSections, ticketTypes))).toBe(code);
  });

  it('allows free tickets', () => {
    expect(() => validateTicketTypes(['s-1'], [tt('Free', ['s-1'], 0)])).not.toThrow();
  });
});

describe('cancelling an event', () => {
  const startsAt = new Date('2030-01-15T14:30:00.000Z');
  const hoursAfter = (from: Date, hours: number) => new Date(from.getTime() + hours * 3_600_000);
  const endsAt = hoursAfter(startsAt, 48);

  it('is possible until it is over, half a day after its end', () => {
    expect(() =>
      assertNotOver(
        { startsAt, endsAt },
        new Date(hoursAfter(endsAt, SHOW_OVER_AFTER_HOURS).getTime() - 1),
      ),
    ).not.toThrow();
    expect(
      errorCode(() =>
        assertNotOver({ startsAt, endsAt }, hoursAfter(endsAt, SHOW_OVER_AFTER_HOURS)),
      ),
    ).toBe('event.over');
    expect(
      errorCode(() =>
        assertNotOver({ startsAt, endsAt: null }, hoursAfter(startsAt, SHOW_OVER_AFTER_HOURS)),
      ),
    ).toBe('event.over');
  });

  it('ends before its money may be paid out, so that no refund has to come from another event', () => {
    expect(SHOW_OVER_AFTER_HOURS).toBeLessThan(PAYOUT_DELAY_DAYS * 24);
  });

  it('is for good', () => {
    expect(() => assertNotCancelled(null)).not.toThrow();
    expect(errorCode(() => assertNotCancelled(startsAt))).toBe('event.cancelled');
  });
});

describe('what an event is', () => {
  it('takes the category from the type', () => {
    expect(classify({ type: 'treks' })).toEqual({
      type: 'treks',
      category: 'outdoors',
      suggestedType: null,
    });
    expect(classify({ type: 'treks', category: 'outdoors' })).toEqual({
      type: 'treks',
      category: 'outdoors',
      suggestedType: null,
    });
  });

  it('takes a category alone, as before there were types', () => {
    expect(classify({ category: 'music' })).toEqual({
      type: null,
      category: 'music',
      suggestedType: null,
    });
    expect(classify({})).toEqual({ type: null, category: 'other', suggestedType: null });
  });

  it('keeps a word of the organizer when no type fits', () => {
    expect(classify({ suggestedType: 'Kite flying' })).toEqual({
      type: null,
      category: 'other',
      suggestedType: 'Kite flying',
    });
  });

  it('refuses two answers that contradict each other', () => {
    expect(errorCode(() => classify({ type: 'garba', category: 'dance' }))).toBe(
      'event.wrong_category',
    );
    expect(errorCode(() => classify({ type: 'garba', suggestedType: 'Garba' }))).toBe(
      'event.type_and_suggestion',
    );
    // Whoever calls it something of their own stands under no category
    expect(errorCode(() => classify({ category: 'music', suggestedType: 'Kite flying' }))).toBe(
      'event.wrong_category',
    );
    expect(classify({ category: 'other', suggestedType: 'Kite flying' })).toMatchObject({
      category: 'other',
    });
  });
});

describe('validateEventSettings', () => {
  it('applies defaults of 8 minute holds, 10 tickets per hold and no limit per person', () => {
    expect(validateEventSettings({})).toEqual({
      holdTtlSeconds: 480,
      maxTicketsPerHold: 10,
      maxTicketsPerPerson: null,
    });
  });

  it.each([
    [{ holdTtlSeconds: 59 }, 'event.invalid_hold_ttl'],
    [{ holdTtlSeconds: 3601 }, 'event.invalid_hold_ttl'],
    [{ holdTtlSeconds: 90.5 }, 'event.invalid_hold_ttl'],
    [{ maxTicketsPerHold: 0 }, 'event.invalid_max_tickets'],
    [{ maxTicketsPerHold: 51 }, 'event.invalid_max_tickets'],
    [{ maxTicketsPerPerson: 9 }, 'event.invalid_person_limit'],
    [{ maxTicketsPerHold: 4, maxTicketsPerPerson: 3 }, 'event.invalid_person_limit'],
    [{ maxTicketsPerPerson: 51 }, 'event.invalid_person_limit'],
    [{ maxTicketsPerPerson: 10.5 }, 'event.invalid_person_limit'],
  ])('rejects %o', (settings, code) => {
    expect(errorCode(() => validateEventSettings(settings))).toBe(code);
  });

  it('falls back to defaults for values passed as undefined', () => {
    expect(
      validateEventSettings({
        holdTtlSeconds: undefined,
        maxTicketsPerHold: undefined,
        maxTicketsPerPerson: undefined,
      }),
    ).toEqual({
      holdTtlSeconds: 480,
      maxTicketsPerHold: 10,
      maxTicketsPerPerson: null,
    });
  });

  it('keeps valid bounds', () => {
    expect(
      validateEventSettings({ holdTtlSeconds: 60, maxTicketsPerHold: 50, maxTicketsPerPerson: 50 }),
    ).toEqual({
      holdTtlSeconds: 60,
      maxTicketsPerHold: 50,
      maxTicketsPerPerson: 50,
    });
    expect(validateEventSettings({ maxTicketsPerHold: 4, maxTicketsPerPerson: 4 })).toMatchObject({
      maxTicketsPerPerson: 4,
    });
  });
});

describe('nextStatusOnPublish', () => {
  it('puts a draft event on sale', () => {
    expect(nextStatusOnPublish('draft')).toBe('on_sale');
  });

  it.each(['on_sale', 'closed'] as const)('refuses to publish an event that is %s', (status) => {
    expect(errorCode(() => nextStatusOnPublish(status))).toBe('event.not_draft');
  });
});

describe('assertPublished', () => {
  it.each(['on_sale', 'closed'] as const)(
    'lets sales be closed or reopened while the event is %s',
    (status) => {
      expect(() => assertPublished(status)).not.toThrow();
    },
  );

  it('refuses a draft, which has no sales', () => {
    expect(errorCode(() => assertPublished('draft'))).toBe('event.not_published');
  });
});

describe('assertTimesFit', () => {
  const at = (time: string) => new Date(`2027-03-${time}:00Z`);
  const evening = {
    startsAt: at('01T19:00'),
    endsAt: at('01T22:00'),
    doorsAt: at('01T18:00'),
    salesOpenAt: at('01T09:00'),
    salesEndAt: at('01T17:00'),
  };
  const none = { endsAt: null, doorsAt: null, salesOpenAt: null, salesEndAt: null };
  const wrong = (change: Partial<EventTimes>) =>
    errorCode(() => assertTimesFit({ ...evening, ...change }));

  it('accepts an event that only says when it starts', () => {
    expect(() => assertTimesFit({ startsAt: at('01T19:00'), ...none })).not.toThrow();
  });

  it('accepts times in their order, and those that touch', () => {
    expect(() => assertTimesFit(evening)).not.toThrow();
    expect(() =>
      assertTimesFit({ ...evening, doorsAt: evening.startsAt, salesEndAt: evening.endsAt }),
    ).not.toThrow();
    expect(() =>
      assertTimesFit({ ...evening, endsAt: at('28T22:00'), salesEndAt: at('28T20:00') }),
    ).not.toThrow();
    expect(() =>
      assertTimesFit({ ...evening, endsAt: new Date('2028-03-01T19:00:00Z') }),
    ).not.toThrow();
  });

  it.each<[string, Partial<EventTimes>, string]>([
    ['ends as it starts', { endsAt: evening.startsAt }, 'event.ends_before_start'],
    ['ends before it starts', { endsAt: at('01T18:59') }, 'event.ends_before_start'],
    ['lasts longer than a year', { endsAt: new Date('2028-03-01T19:00:01Z') }, 'event.too_long'],
    ['opens its doors after the start', { doorsAt: at('01T19:01') }, 'event.invalid_doors'],
    [
      'opens its doors days before',
      {
        doorsAt: at('01T18:59'),
        startsAt: at('02T19:00'),
        endsAt: null,
        salesEndAt: null,
        salesOpenAt: null,
      },
      'event.invalid_doors',
    ],
    [
      'opens sales as it starts',
      { salesOpenAt: evening.startsAt, salesEndAt: null },
      'event.sales_open_after_start',
    ],
    ['sells after its end', { salesEndAt: at('01T22:01') }, 'event.sales_end_after_event'],
    [
      'sells after its start, without an end',
      { endsAt: null, salesEndAt: at('01T19:01') },
      'event.sales_end_after_event',
    ],
    [
      'ends sales as they open',
      { salesEndAt: evening.salesOpenAt },
      'event.sales_end_before_opening',
    ],
  ])('refuses an event that %s', (_case, change, code) => {
    expect(wrong(change)).toBe(code);
  });
});

describe('assertNotOpened', () => {
  const now = new Date('2027-03-01T12:00:00Z');

  it('lets an opening be moved while it is still to come', () => {
    expect(() => assertNotOpened(new Date('2027-03-01T12:00:01Z'), now)).not.toThrow();
  });

  it.each([null, now, new Date('2027-02-28T12:00:00Z')])(
    'refuses once sales have opened (at %s)',
    (salesOpenAt) => {
      expect(errorCode(() => assertNotOpened(salesOpenAt, now))).toBe('event.sales_opened');
    },
  );
});

describe('assertOpensInFuture', () => {
  const now = new Date('2027-03-01T12:00:00Z');

  it('accepts a time still to come, and no other', () => {
    expect(() => assertOpensInFuture(new Date('2027-03-01T12:00:01Z'), now)).not.toThrow();
    expect(errorCode(() => assertOpensInFuture(now, now))).toBe('event.sales_open_in_past');
  });
});

describe('assertStillToCome', () => {
  const now = new Date('2027-03-01T12:00:00Z');
  const later = new Date('2027-03-01T12:00:01Z');

  it('accepts an event that starts and sells later', () => {
    expect(() => assertStillToCome({ startsAt: later, salesEndAt: null }, now)).not.toThrow();
    expect(() => assertStillToCome({ startsAt: later, salesEndAt: later }, now)).not.toThrow();
  });

  it.each(['2027-03-01T12:00:00Z', '2027-02-28T09:00:00Z'])(
    'rejects an event starting at %s',
    (startsAt) => {
      expect(
        errorCode(() => assertStillToCome({ startsAt: new Date(startsAt), salesEndAt: null }, now)),
      ).toBe('event.starts_in_past');
    },
  );

  it('rejects one that nobody could buy any more', () => {
    expect(errorCode(() => assertStillToCome({ startsAt: later, salesEndAt: now }, now))).toBe(
      'event.sales_end_in_past',
    );
  });
});

describe('an end that software has guessed', () => {
  const startsAt = new Date('2027-01-08T12:30:00Z');
  const guessed = (hours: number | null) => () =>
    assertGuessFits({
      startsAt,
      endsAt: hours === null ? null : new Date(startsAt.getTime() + hours * 3_600_000),
    });

  it('is a few hours after the start: the guess can still move, and the payout waits for the end', () => {
    expect(guessed(6)).not.toThrow();
    expect(errorCode(guessed(52))).toBe('event.guess_too_long');
    expect(errorCode(guessed(6.01))).toBe('event.guess_too_long');
  });

  it('is nothing without an end', () => {
    expect(guessed(null)).not.toThrow();
  });
});

describe('fewer places than the venue has', () => {
  const sections = [
    { id: 'stalls', kind: 'reserved' as const, capacity: 100 },
    { id: 'floor', kind: 'general_admission' as const, capacity: 300 },
    { id: 'balcony', kind: 'general_admission' as const, capacity: 50 },
  ];

  it('add up to what the event sells, and none at all is the whole venue', () => {
    expect(resolveSectionLimits(sections, [{ sectionId: 'floor', places: 20 }])).toEqual({
      limits: [{ sectionId: 'floor', places: 20 }],
      capacity: 170,
    });
    expect(resolveSectionLimits(sections, [])).toEqual({ limits: [], capacity: null });
    expect(resolveSectionLimits(sections, [{ sectionId: 'floor', places: 300 }])).toEqual({
      limits: [],
      capacity: null,
    });
  });

  it('are of standing sections of this venue, each once', () => {
    expect(
      errorCode(() => resolveSectionLimits(sections, [{ sectionId: 'stalls', places: 20 }])),
    ).toBe('event.limit_not_standing');
    expect(
      errorCode(() => resolveSectionLimits(sections, [{ sectionId: 'floor', places: 301 }])),
    ).toBe('event.limit_too_high');
    expect(
      errorCode(() => resolveSectionLimits(sections, [{ sectionId: 'elsewhere', places: 1 }])),
    ).toBe('event.unknown_section');
    expect(
      errorCode(() =>
        resolveSectionLimits(sections, [
          { sectionId: 'floor', places: 1 },
          { sectionId: 'floor', places: 2 },
        ]),
      ),
    ).toBe('event.section_limited_twice');
  });
});
