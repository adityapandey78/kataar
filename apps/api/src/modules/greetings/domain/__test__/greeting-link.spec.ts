import { describe, expect, it } from 'vitest';
import {
  assertCanChangeGreeting,
  assertLinkWorks,
  toGreetingLink,
  readOrgId,
  createToken,
  hashToken,
} from '@/modules/greetings/domain/greeting-link.js';

const now = new Date('2026-06-01T12:00:00Z');
const later = (hours: number) => new Date(now.getTime() + hours * 3_600_000);
const event = { startsAt: later(48), endsAt: null, cancelledAt: null, stoppedBecause: null };
const link = { linkExpiresAt: later(1), tries: 0 };
const codeOf = (check: () => void) => {
  try {
    check();
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return null;
};

describe("the token in a performer's link", () => {
  const orgId = '0198f0aa-1111-7222-8333-444455556666';

  it('says whose it is, so that it can be looked up inside that organization', () => {
    const token = createToken(orgId);
    expect(token).toMatch(/^[A-Za-z0-9_-]{64}$/);
    expect(readOrgId(token)).toBe(orgId);
  });

  it('is another one each time, and is kept as a fingerprint only', () => {
    const [one, other] = [createToken(orgId), createToken(orgId)];
    expect(one).not.toBe(other);
    expect(hashToken(one)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(one)).not.toBe(hashToken(other));
  });

  it('is nothing at all when it is not as long as ours, or has other letters', () => {
    const token = createToken(orgId);
    for (const wrong of [
      '',
      'x',
      token.slice(1),
      `${token}a`,
      `${token.slice(1)}!`,
      `${token.slice(1)}=`,
    ]) {
      expect(readOrgId(wrong)).toBeNull();
    }
  });

  it('stands in the address of our page', () => {
    expect(toGreetingLink('https://kataar.test', 'abc')).toBe('https://kataar.test/greeting/abc');
  });
});

describe('whether a link still works', () => {
  it('does for seven days, for an event that is to come', () => {
    expect(codeOf(() => assertLinkWorks(link, event, now))).toBeNull();
    expect(codeOf(() => assertLinkWorks({ ...link, linkExpiresAt: now }, event, now))).toBe(
      'greeting.link_expired',
    );
  });

  it('does until the event is over, by its end or else by its start', () => {
    expect(
      codeOf(() => assertLinkWorks(link, { ...event, startsAt: later(-2), endsAt: later(1) }, now)),
    ).toBeNull();
    expect(codeOf(() => assertLinkWorks(link, { ...event, startsAt: later(-2) }, now))).toBe(
      'greeting.event_over',
    );
    expect(
      codeOf(() => assertLinkWorks(link, { ...event, startsAt: later(-2), endsAt: now }, now)),
    ).toBe('greeting.event_over');
  });

  it('does not while Kataar has stopped the event, or once it is cancelled', () => {
    expect(
      codeOf(() => assertLinkWorks(link, { ...event, stoppedBecause: 'We ask the venue.' }, now)),
    ).toBe('greeting.event_off');
    expect(codeOf(() => assertLinkWorks(link, { ...event, cancelledAt: now }, now))).toBe(
      'greeting.event_off',
    );
  });

  it('does not after ten files that were no use', () => {
    expect(codeOf(() => assertLinkWorks({ ...link, tries: 9 }, event, now))).toBeNull();
    expect(codeOf(() => assertLinkWorks({ ...link, tries: 10 }, event, now))).toBe(
      'greeting.too_many_tries',
    );
  });
});

describe('changing a greeting', () => {
  it('ends when the event is cancelled', () => {
    expect(codeOf(() => assertCanChangeGreeting(event))).toBeNull();
    expect(codeOf(() => assertCanChangeGreeting({ cancelledAt: now }))).toBe('event.cancelled');
  });
});
