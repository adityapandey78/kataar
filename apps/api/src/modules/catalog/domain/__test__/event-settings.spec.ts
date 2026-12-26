import { describe, expect, it } from 'vitest';
import { validateEventSettings } from '@/modules/catalog/domain/event-settings.js';
import { errorCode } from '@test/unit/domain-error.js';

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
