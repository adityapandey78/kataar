import { describe, expect, it } from 'vitest';
import { computeEventVersion } from '@/modules/catalog/domain/event-version.js';

const NOTHING_SAID = { level: null, included: [], forChildren: null } as never;
const type = { id: 't', name: 'Floor', priceMinor: 100, currency: 'INR', sectionIds: ['s'] };
const event = { id: 'e', name: 'Jazz', startsAt: new Date('2027-01-02T13:30:00Z') };
const noDetails = {
  sectionLimits: [],
  video: null,
  people: { performers: [], sponsors: [] },
  visit: NOTHING_SAID,
};

// Forms that were open during a release send back the version from before it. So these must stay as they are
describe('the version of an event', () => {
  it('leaves out what an event does not have', () => {
    expect(
      computeEventVersion({ ...event, ticketTypes: [{ ...type, batches: [] }] }, noDetails),
    ).toBe('V_CgtUL7Rpt9Z93WqCaUuH8vQOGW6Kaof42ePeY4M3g');
  });

  it('is made of everything else, in one order', () => {
    expect(
      computeEventVersion(
        { ...event, ticketTypes: [{ ...type, batches: [{ name: 'Early', priceMinor: 50 }] }] },
        {
          sectionLimits: [{ sectionId: 's', places: 5 }],
          video: { id: 'v' } as never,
          people: { performers: [{ id: 'p', name: 'Asha' }], sponsors: [] } as never,
          visit: { level: null, included: [], forChildren: false } as never,
        },
      ),
    ).toBe('LOhrvcRcjHdiCuoEoszBI0TLe-LaeofNq1kaaVY2nKk');
  });
});
