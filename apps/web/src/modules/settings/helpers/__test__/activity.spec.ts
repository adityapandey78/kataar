import { describe, expect, it } from 'vitest';
import { AUDIT_ACTIONS, AUDIT_KINDS } from '@kataar/shared';
import { activityPath, parseActivityFilters } from '@/modules/settings/helpers/activity-filters';
import {
  formatDayHeading,
  activitySentence,
  getActorName,
} from '@/modules/settings/helpers/activity-text';
import type { ActivityEntry } from '@/modules/settings/types/services';

const ID = '0197b7a2-0000-7000-8000-00009f2c41ab';
const entry = (action: string, part: Partial<ActivityEntry> = {}): ActivityEntry => ({
  id: ID,
  createdAt: '2027-01-10T04:00:00.000Z',
  action,
  actor: { type: 'user', id: 'u1', name: 'Meera' },
  target: null,
  metadata: {},
  ...part,
});
const text = (activity: ActivityEntry) =>
  activitySentence(activity)
    .map((part) => (typeof part === 'string' ? part : part.name))
    .join('');
const target = (type: string, name: string | null, orderId: string | null = null) => ({
  type,
  id: ID,
  name,
  orderId,
});

describe('the activity in words', () => {
  it.each([
    [entry('event.published', { target: target('event', 'Monsoon') }), 'put Monsoon on sale'],
    [entry('event.published', { target: target('event', null) }), 'put event 9F2C41AB on sale'],
    [
      entry('booking.refunded', {
        target: target('booking', '1A2B3C4D', 'h1'),
        metadata: { amountMinor: 250_000, currency: 'INR' },
      }),
      'refunded ₹2,500 on order 1A2B3C4D',
    ],
    [
      entry('member.role_updated', {
        target: target('member', 'Ravi'),
        metadata: { userId: 'u2', from: 'support', to: 'event_manager' },
      }),
      'changed Ravi from Support to Event manager',
    ],
    [
      entry('member.removed', { target: target('member', 'Meera'), metadata: { userId: 'u1' } }),
      'left the team',
    ],
    [
      entry('member.removed', { target: target('member', 'Ravi'), metadata: { userId: 'u2' } }),
      'removed Ravi',
    ],
    [
      entry('booking.created', {
        target: target('booking', '1A2B3C4D', 'h1'),
        metadata: { totalMinor: 0 },
      }),
      'gave out free tickets, order 1A2B3C4D',
    ],
    [
      entry('orders.downloaded', { metadata: { from: '2027-01-01', to: '2027-01-31' } }),
      'downloaded the orders from Fri 1 Jan to Sun 31 Jan',
    ],
    [
      entry('event.poster_changed', {
        target: target('event', 'Monsoon'),
        metadata: { pictureId: 'p2', pictureBefore: 'p1' },
      }),
      'changed the poster of Monsoon',
    ],
    [
      entry('event.poster_changed', {
        target: target('event', 'Monsoon'),
        metadata: { pictureId: null, pictureBefore: 'p1' },
      }),
      'took the picture off the poster of Monsoon',
    ],
    [
      entry('event.end_said', {
        target: target('event', 'Monsoon'),
        metadata: { endsAt: '2027-01-02T17:00:00.000Z', endsAtBefore: '2027-01-02T17:00:00.000Z' },
      }),
      'said that Monsoon ends when we guessed',
    ],
    [
      entry('event.end_said', {
        target: target('event', 'Monsoon'),
        metadata: { endsAt: '2027-01-02T18:00:00.000Z', endsAtBefore: null },
      }),
      'said when Monsoon ends',
    ],
    [
      entry('event.people_changed', {
        target: target('event', 'Monsoon'),
        metadata: {
          performers: [{ name: 'Meera', link: null, pictureId: null }],
          performersBefore: [],
        },
      }),
      'changed who is on stage or supports Monsoon',
    ],
    [
      entry('event.people_changed', {
        target: target('event', 'Monsoon'),
        actor: { type: 'system', id: null, name: null },
        metadata: { pictureId: null, pictureBefore: 'p1' },
      }),
      'took a picture next to a name off Monsoon',
    ],
    [
      entry('event.rules_changed', {
        target: target('event', 'Monsoon'),
        metadata: { minAge: 18, minAgeBefore: null },
      }),
      'changed the age, the languages or the terms of Monsoon. Before: All ages',
    ],
    [
      entry('event.rules_changed', {
        target: target('event', 'Monsoon'),
        metadata: { minAge: 16, minAgeBefore: 16 },
      }),
      'changed the age, the languages or the terms of Monsoon',
    ],
    [entry('event.cancelled', { target: target('event', 'Monsoon') }), 'cancelled Monsoon'],
    [
      entry('booking.cancelled', {
        target: target('booking', '1A2B3C4D', 'h1'),
        metadata: { amountMinor: 250_000, currency: 'INR' },
      }),
      'gave ₹2,500 back for a cancelled event, order 1A2B3C4D',
    ],
    [
      entry('booking.cancelled', { target: target('booking', '1A2B3C4D', 'h1') }),
      'took back the tickets of a cancelled event, order 1A2B3C4D',
    ],
    [
      entry('event.date_changed', {
        target: target('event', 'Monsoon'),
        metadata: {
          startsAt: '2027-02-05T14:30:00.000Z',
          startsAtBefore: '2027-01-29T14:30:00.000Z',
        },
      }),
      'moved Monsoon from Fri 29 Jan, 8:00 pm to Fri 5 Feb, 8:00 pm',
    ],
    [
      entry('event.deleted', { target: target('event', null), metadata: { name: 'Monsoon' } }),
      'deleted the draft of Monsoon',
    ],
    [
      entry('event.pass_followed', {
        target: target('event', 'All four nights'),
        metadata: { endsAt: '2027-02-05T14:30:00.000Z' },
      }),
      'let All four nights reach one of its dates that was moved',
    ],
    [
      entry('booking.taken_back', {
        target: target('booking', '1A2B3C4D', 'h1'),
        metadata: { amountMinor: 250_000, currency: 'INR', paidBy: 'upi' },
      }),
      'cancelled order 1A2B3C4D. To give back by hand: ₹2,500 (UPI)',
    ],
    [
      entry('booking.taken_back', {
        target: target('booking', '1A2B3C4D', 'h1'),
        metadata: { amountMinor: 250_000, currency: 'INR', paidBy: null },
      }),
      'cancelled order 1A2B3C4D. To give back by hand: ₹2,500',
    ],
    [
      entry('booking.taken_back', {
        target: target('booking', '1A2B3C4D', 'h1'),
        metadata: { amountMinor: 0, currency: 'INR', paidBy: 'free' },
      }),
      'cancelled order 1A2B3C4D',
    ],
    [
      entry('booking.returned', { target: target('booking', '1A2B3C4D', 'h1') }),
      'gave back order 1A2B3C4D, because the event was moved',
    ],
    [entry('something.new'), 'something.new'],
  ])('%#: %s', (activity, sentence) => {
    expect(text(activity)).toBe(sentence);
  });

  it('has a sentence for every action there is', () => {
    for (const action of Object.values(AUDIT_ACTIONS).flat()) {
      expect(text(entry(action))).not.toBe(action);
    }
  });

  it('leads to what has a page', () => {
    expect(
      activitySentence(
        entry('booking.refunded', { target: target('booking', '1A2B3C4D', 'h1') }),
      )[1],
    ).toMatchObject({ href: '/dashboard/orders/h1' });
  });

  it('names who did it', () => {
    expect(getActorName(entry('x', { actor: { type: 'api_key', id: 'k', name: 'Till' } }))).toBe(
      'API key Till',
    );
    expect(getActorName(entry('x', { actor: { type: 'system', id: null, name: null } }))).toBe(
      'Kataar',
    );
    expect(getActorName(entry('x', { actor: { type: 'user', id: ID, name: null } }))).toBe(
      'person 9F2C41AB',
    );
  });

  it("names the days in the reader's own timezone", () => {
    const now = Date.parse('2027-01-10T20:00:00Z');
    expect(formatDayHeading('2027-01-10T04:00:00Z', 'UTC', now)).toBe('Today');
    expect(formatDayHeading('2027-01-10T04:00:00Z', 'Asia/Kolkata', now)).toBe('Yesterday');
    expect(formatDayHeading('2026-12-31T04:00:00Z', 'UTC', now)).toBe('Thu 31 Dec 2026');
  });

  it('keeps its filters in the address', () => {
    for (const address of [
      '',
      'actor=u1',
      'actor=u1&kind=all',
      'from=2027-01-10&to=2027-01-12&actor=u1',
      ...AUDIT_KINDS.map((kind) => `kind=${kind}`),
    ]) {
      expect(activityPath(parseActivityFilters(new URLSearchParams(address)))).toBe(
        `/dashboard/settings/activity${address && `?${address}`}`,
      );
    }
    expect(parseActivityFilters(new URLSearchParams('kind=gossip')).kind).toBe('not_sales');
  });
});
