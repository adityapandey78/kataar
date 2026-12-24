import { describe, expect, it } from 'vitest';
import { errorCode } from '@test/unit/domain-error.js';
import { assertNotOpened, assertOpensInFuture, assertPublished, assertSalesOpenBeforeStart, assertStartsInFuture, classify, nextStatusOnPublish, type TicketTypeSpec, validateEventSettings, validateTicketTypes } from '@/modules/catalog/domain/event-rules.js';

const tt = (name: string, sectionIds: string[], priceMinor = 150_000, currency = 'INR'): TicketTypeSpec => ({
  name,
  priceMinor,
  currency,
  sectionIds,
});

describe('validateTicketTypes', () => {
  const venueSections = ['s-gold', 's-silver', 's-floor'];

  it('accepts ticket types that price every section exactly once', () => {
    expect(() => validateTicketTypes(venueSections, [tt('Gold', ['s-gold']), tt('Rest', ['s-silver', 's-floor'])])).not.toThrow();
  });

  it.each([
    ['no ticket types', [], 'event.no_ticket_types'],
    ['a section left unpriced', [tt('Gold', ['s-gold', 's-silver'])], 'event.section_unassigned'],
    ['a section priced twice', [tt('A', venueSections), tt('B', ['s-gold'])], 'event.section_assigned_twice'],
    ['a section from another venue', [tt('A', [...venueSections, 's-elsewhere'])], 'event.unknown_section'],
    ['a ticket type without sections', [tt('A', venueSections), tt('Empty', [])], 'event.ticket_type_without_sections'],
    ['duplicate ticket type names', [tt('Gold', ['s-gold']), tt('gold ', ['s-silver', 's-floor'])], 'event.duplicate_ticket_type'],
    ['a negative price', [tt('A', venueSections, -1)], 'event.invalid_price'],
    ['a fractional price', [tt('A', venueSections, 10.5)], 'event.invalid_price'],
    ['an unsafe integer price', [tt('A', venueSections, Number.MAX_SAFE_INTEGER + 2)], 'event.invalid_price'],
    ['a lowercase currency', [tt('A', venueSections, 100, 'inr')], 'event.invalid_currency'],
    ['mixed currencies', [tt('A', ['s-gold'], 100, 'INR'), tt('B', ['s-silver', 's-floor'], 100, 'USD')], 'event.mixed_currencies'],
  ] as [string, TicketTypeSpec[], string][])('rejects %s', (_case, ticketTypes, code) => {
    expect(errorCode(() => validateTicketTypes(venueSections, ticketTypes))).toBe(code);
  });

  it('allows free tickets', () => {
    expect(() => validateTicketTypes(['s-1'], [tt('Free', ['s-1'], 0)])).not.toThrow();
  });
});

describe('what an event is', () => {
  it('takes the category from the type', () => {
    expect(classify({ type: 'treks' })).toEqual({ type: 'treks', category: 'outdoors', suggestedType: null });
    expect(classify({ type: 'treks', category: 'outdoors' })).toEqual({ type: 'treks', category: 'outdoors', suggestedType: null });
  });

  it('takes a category alone, as before there were types', () => {
    expect(classify({ category: 'music' })).toEqual({ type: null, category: 'music', suggestedType: null });
    expect(classify({})).toEqual({ type: null, category: 'other', suggestedType: null });
  });

  it('keeps a word of the organizer when no type fits', () => {
    expect(classify({ suggestedType: 'Kite flying' })).toEqual({ type: null, category: 'other', suggestedType: 'Kite flying' });
  });

  it('refuses two answers that contradict each other', () => {
    expect(errorCode(() => classify({ type: 'garba', category: 'dance' }))).toBe('event.wrong_category');
    expect(errorCode(() => classify({ type: 'garba', suggestedType: 'Garba' }))).toBe('event.type_and_suggestion');
    // Whoever calls it something of their own stands under no category
    expect(errorCode(() => classify({ category: 'music', suggestedType: 'Kite flying' }))).toBe('event.wrong_category');
    expect(classify({ category: 'other', suggestedType: 'Kite flying' })).toMatchObject({ category: 'other' });
  });
});

describe('validateEventSettings', () => {
  it('applies defaults of 8 minute holds, 10 tickets per hold and no limit per person', () => {
    expect(validateEventSettings({})).toEqual({ holdTtlSeconds: 480, maxTicketsPerHold: 10, maxTicketsPerPerson: null });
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
    expect(validateEventSettings({ holdTtlSeconds: undefined, maxTicketsPerHold: undefined, maxTicketsPerPerson: undefined })).toEqual({
      holdTtlSeconds: 480,
      maxTicketsPerHold: 10,
      maxTicketsPerPerson: null,
    });
  });

  it('keeps valid bounds', () => {
    expect(validateEventSettings({ holdTtlSeconds: 60, maxTicketsPerHold: 50, maxTicketsPerPerson: 50 })).toEqual({
      holdTtlSeconds: 60,
      maxTicketsPerHold: 50,
      maxTicketsPerPerson: 50,
    });
    expect(validateEventSettings({ maxTicketsPerHold: 4, maxTicketsPerPerson: 4 })).toMatchObject({ maxTicketsPerPerson: 4 });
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
  it.each(['on_sale', 'closed'] as const)('lets sales be closed or reopened while the event is %s', (status) => {
    expect(() => assertPublished(status)).not.toThrow();
  });

  it('refuses a draft, which has no sales', () => {
    expect(errorCode(() => assertPublished('draft'))).toBe('event.not_published');
  });
});

describe('assertSalesOpenBeforeStart', () => {
  const startsAt = new Date('2027-03-01T19:00:00Z');

  it.each([null, new Date('2027-03-01T18:59:59Z')])('accepts sales that open at %s', (salesOpenAt) => {
    expect(() => assertSalesOpenBeforeStart(salesOpenAt, startsAt)).not.toThrow();
  });

  it('refuses sales that would open when the event starts, or later', () => {
    expect(errorCode(() => assertSalesOpenBeforeStart(startsAt, startsAt))).toBe('event.sales_open_after_start');
  });
});

describe('assertNotOpened', () => {
  const now = new Date('2027-03-01T12:00:00Z');

  it('lets an opening be moved while it is still to come', () => {
    expect(() => assertNotOpened(new Date('2027-03-01T12:00:01Z'), now)).not.toThrow();
  });

  it.each([null, now, new Date('2027-02-28T12:00:00Z')])('refuses once sales have opened (at %s)', (salesOpenAt) => {
    expect(errorCode(() => assertNotOpened(salesOpenAt, now))).toBe('event.sales_opened');
  });
});

describe('assertOpensInFuture', () => {
  const now = new Date('2027-03-01T12:00:00Z');

  it('accepts a time still to come, and no other', () => {
    expect(() => assertOpensInFuture(new Date('2027-03-01T12:00:01Z'), now)).not.toThrow();
    expect(errorCode(() => assertOpensInFuture(now, now))).toBe('event.sales_open_in_past');
  });
});

describe('assertStartsInFuture', () => {
  const now = new Date('2027-03-01T12:00:00Z');

  it('accepts an event starting later', () => {
    expect(() => assertStartsInFuture(new Date('2027-03-01T12:00:01Z'), now)).not.toThrow();
  });

  it.each(['2027-03-01T12:00:00Z', '2027-02-28T09:00:00Z'])('rejects an event starting at %s', (startsAt) => {
    expect(errorCode(() => assertStartsInFuture(new Date(startsAt), now))).toBe('event.starts_in_past');
  });
});
