import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  EventDetails,
  EventSetup,
  Json,
  OrganizerProfile,
  TicketView,
  VenueDetails,
} from '@kataar/shared';
import { eventFor, smallTheatre, type VenueResponse } from '@test/fixtures.js';
import {
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  signInWithCode,
  type TestApp,
} from '@test/support.js';

const STADIUM = { latitude: 12.97883, longitude: 77.59962 };
const GATE_4 = { latitude: 12.9795, longitude: 77.6001 };

/** Age, language and terms, the way there, and who sells: a buyer sees all of it before paying. */
describe('what a buyer has to know (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'to-know');
  });
  afterAll(() => t.app.close());

  const newVenue = async (more: object = {}) =>
    (await organizer.api('POST', '/v1/venues', { ...smallTheatre, ...more })).json<
      Json<VenueDetails>
    >();
  const free = (venue: VenueResponse) => ({
    ticketTypes: [
      {
        name: 'Entry',
        priceMinor: 0,
        currency: 'INR',
        sectionIds: venue.sections.map(({ id }) => id),
      },
    ],
  });
  const onSale = async (venue: VenueResponse, change: object = {}) => {
    const event = (
      await organizer.api('POST', '/v1/events', eventFor(venue, { ...free(venue), ...change }))
    ).json<Json<EventSetup>>();
    expect((await organizer.api('POST', `/v1/events/${event.id}/publish`)).statusCode).toBe(200);
    return event;
  };
  const seenByBuyers = async (id: string) =>
    (await t.http.inject({ method: 'GET', url: `/v1/store/${organizer.slug}/events/${id}` })).json<
      Json<EventDetails>
    >();
  const place = (venueId: string, body: object, by = organizer) =>
    by.api('PUT', `/v1/venues/${venueId}/place`, body);
  const lastDone = async () =>
    (await organizer.owner.request('GET', '/v1/audit-events?limit=1')).json<{
      data: { action: string; metadata: unknown }[];
    }>().data[0];
  const codeOf = async (response: ReturnType<typeof place>) => {
    const { statusCode, json } = await response;
    return [statusCode, json<{ code?: string }>().code];
  };

  describe('age, language and terms', () => {
    it('are kept with an event and shown to buyers', async () => {
      const said = { minAge: 18, languages: ['hi', 'en'], terms: 'No re-entry.' };
      const event = await onSale(await newVenue(), said);
      expect(event).toMatchObject(said);
      expect(await seenByBuyers(event.id)).toMatchObject(said);
    });

    it('say nothing when nobody said', async () => {
      const event = await onSale(await newVenue());
      expect(await seenByBuyers(event.id)).toMatchObject({
        minAge: null,
        languages: [],
        terms: null,
      });
    });

    it('can be put right while on sale, and the activity says what it was before', async () => {
      const event = await onSale(await newVenue(), {
        minAge: 16,
        languages: ['hi'],
        terms: 'Money back if it rains.',
      });
      const changed = await organizer.api('PUT', `/v1/events/${event.id}/rules`, {
        minAge: null,
        languages: ['ta'],
        terms: 'Bring an ID.',
      });
      expect([changed.statusCode, changed.json()]).toEqual([
        200,
        expect.objectContaining({ minAge: null, languages: ['ta'], terms: 'Bring an ID.' }),
      ]);
      expect(await lastDone()).toMatchObject({
        action: 'event.rules_changed',
        metadata: {
          minAge: null,
          minAgeBefore: 16,
          languagesBefore: ['hi'],
          termsBefore: 'Money back if it rains.',
        },
      });
    });

    it('are refused when they make no sense', async () => {
      const venue = await newVenue();
      const event = await onSale(venue);
      for (const wrong of [
        { minAge: 0 },
        { minAge: 100 },
        { minAge: 1.5 },
        { languages: ['klingon'] },
        { languages: ['hi', 'hi'] },
        { terms: 'x'.repeat(4001) },
      ]) {
        const { statusCode } = await organizer.api('POST', '/v1/events', eventFor(venue, wrong));
        expect([wrong, statusCode]).toEqual([wrong, 400]);
        const change = await organizer.api('PUT', `/v1/events/${event.id}/rules`, {
          minAge: null,
          languages: [],
          terms: null,
          ...wrong,
        });
        expect([wrong, change.statusCode]).toEqual([wrong, 400]);
      }
      // What is left out is not taken for "take it away"
      expect((await organizer.api('PUT', `/v1/events/${event.id}/rules`, {})).statusCode).toBe(400);
    });
  });

  describe('the way there', () => {
    it('is an address, a point on the map and as many gates as there are, each with its sections', async () => {
      const venue = await newVenue({ address: 'MG Road, Bengaluru 560001', coordinates: STADIUM });
      expect(venue).toMatchObject({
        address: 'MG Road, Bengaluru 560001',
        coordinates: STADIUM,
        gates: [],
      });
      const [stalls, floor] = venue.sections;
      const gates = [
        { name: 'Gate 4', coordinates: GATE_4, note: 'Metro side', sectionIds: [stalls!.id] },
        { name: 'Gate 1', coordinates: null, note: null, sectionIds: [] },
      ];
      const placed = await place(venue.id, { address: 'Cubbon Road', coordinates: STADIUM, gates });
      expect(placed.statusCode).toBe(200);
      expect(placed.json()).toMatchObject({ address: 'Cubbon Road', gates });
      expect(await lastDone()).toMatchObject({ action: 'venue.place_changed' });
      expect((await organizer.api('GET', `/v1/venues/${venue.id}`)).json()).toEqual(placed.json());

      const event = await onSale(venue);
      const seen = await seenByBuyers(event.id);
      expect(seen.venue).toMatchObject({
        address: 'Cubbon Road',
        coordinates: STADIUM,
        gates: [
          { name: 'Gate 4', coordinates: GATE_4, note: 'Metro side' },
          { name: 'Gate 1', coordinates: null },
        ],
      });
      const gate4 = seen.venue.gates[0]!.id;
      expect(seen.sections.map(({ id, gateId }) => [id, gateId])).toEqual([
        [stalls!.id, gate4],
        [floor!.id, null],
      ]);
    });

    it('changes while events are on sale, and takes gates away', async () => {
      const venue = await newVenue();
      const sectionIds = venue.sections.map(({ id }) => id);
      await place(venue.id, {
        address: null,
        coordinates: null,
        gates: [{ name: 'Gate 1', coordinates: null, note: null, sectionIds }],
      });
      const event = await onSale(venue);
      expect(
        (await place(venue.id, { address: null, coordinates: null, gates: [] })).json(),
      ).toMatchObject({ gates: [] });
      expect((await seenByBuyers(event.id)).sections.every(({ gateId }) => gateId === null)).toBe(
        true,
      );
    });

    it('is refused when it is only half there, off the earth, or names a gate or a section twice', async () => {
      const venue = await newVenue();
      const elsewhere = await newVenue();
      const id = venue.sections[0]!.id;
      const gate = (name: string, sectionIds: string[]) => ({
        name,
        coordinates: null,
        note: null,
        sectionIds,
      });
      const with_ = (change: object) =>
        place(venue.id, { address: null, coordinates: null, gates: [], ...change });
      expect((await with_({ coordinates: { latitude: 12 } })).statusCode).toBe(400);
      expect((await place(venue.id, { address: null, gates: [] })).statusCode).toBe(400);
      expect((await with_({ coordinates: { latitude: 91, longitude: 0 } })).statusCode).toBe(400);
      expect(await codeOf(with_({ gates: [gate('Gate 1', []), gate(' gate 1', [])] }))).toEqual([
        422,
        'venue.duplicate_gate',
      ]);
      expect(await codeOf(with_({ gates: [gate('A', [id]), gate('B', [id])] }))).toEqual([
        422,
        'venue.section_two_gates',
      ]);
      expect(await codeOf(with_({ gates: [gate('A', [elsewhere.sections[0]!.id])] }))).toEqual([
        422,
        'venue.unknown_section',
      ]);
      expect(
        (
          await place(
            venue.id,
            { address: null, coordinates: null, gates: [] },
            await createOrganizer(t, 'place-stranger'),
          )
        ).statusCode,
      ).toBe(404);
    });

    it("stands on the ticket, with the buyer's own gate", async () => {
      const venue = await newVenue({ address: 'MG Road', coordinates: STADIUM });
      const [stalls, floor] = venue.sections;
      await place(venue.id, {
        address: 'MG Road',
        coordinates: STADIUM,
        gates: [
          { name: 'Gate 4', coordinates: GATE_4, note: 'Metro side', sectionIds: [floor!.id] },
        ],
      });
      const event = await onSale(venue);
      const buyer = await signInWithCode(t);
      const store = `/v1/store/${organizer.slug}`;
      const { seatIds } = (
        await t.http.inject({
          method: 'GET',
          url: `${store}/events/${event.id}/sections/${stalls!.id}/seats`,
        })
      ).json<{ seatIds: string[] }>();
      const hold = await buyer.request('POST', `${store}/events/${event.id}/holds`, {
        body: { seatIds: [seatIds[0]], generalAdmission: [{ sectionId: floor!.id, quantity: 1 }] },
      });
      expect(
        (await buyer.request('POST', `${store}/holds/${hold.json<{ id: string }>().id}/claim`))
          .statusCode,
      ).toBeLessThan(300);

      const { tickets } = (await buyer.request('GET', `${store}/tickets`)).json<{
        tickets: Json<TicketView>[];
      }>();
      expect(tickets.map(({ section, gate }) => [section, gate])).toEqual([
        ['Stalls', null],
        ['Floor', { name: 'Gate 4', coordinates: GATE_4, note: 'Metro side' }],
      ]);
      expect(tickets[0]!.event).toMatchObject({
        venue: smallTheatre.name,
        city: venue.city,
        address: 'MG Road',
        coordinates: STADIUM,
      });
    });
  });

  describe('who sells', () => {
    const profile = {
      legalName: 'Rang Concerts LLP',
      address: '12 Church Street, Bengaluru',
      email: 'help@rang.example',
      phone: '+91 80 4000 0000',
      gstin: '29ABCDE1234F1Z5',
    };

    it('is told once by an owner or admin, and stands on every event', async () => {
      const event = await onSale(await newVenue());
      expect((await seenByBuyers(event.id)).seller).toBeNull();
      expect((await organizer.owner.request('GET', '/v1/organizer-profile')).json()).toEqual({
        profile: null,
      });

      const saved = await organizer.owner.request('PUT', '/v1/organizer-profile', {
        body: profile,
      });
      expect([saved.statusCode, saved.json<Json<{ profile: OrganizerProfile }>>()]).toEqual([
        200,
        { profile },
      ]);
      expect((await seenByBuyers(event.id)).seller).toEqual(profile);

      await organizer.owner.request('PUT', '/v1/organizer-profile', {
        body: { ...profile, phone: null, gstin: null },
      });
      expect((await seenByBuyers(event.id)).seller).toEqual({
        ...profile,
        phone: null,
        gstin: null,
      });
      expect(await lastDone()).toMatchObject({
        action: 'organization.profile_changed',
        metadata: { before: profile },
      });
    });

    it('is not for an API key or for others on the team, and a GSTIN and a phone number have to look like one', async () => {
      expect((await organizer.api('PUT', '/v1/organizer-profile', profile)).statusCode).toBe(403);
      const manager = await inviteMember(t, organizer, 'event_manager');
      expect(
        (await manager.request('PUT', '/v1/organizer-profile', { body: profile })).statusCode,
      ).toBe(403);
      expect(
        (
          await organizer.owner.request('PUT', '/v1/organizer-profile', {
            body: { ...profile, gstin: '29ABCDE' },
          })
        ).statusCode,
      ).toBe(400);
      expect(
        (
          await organizer.owner.request('PUT', '/v1/organizer-profile', {
            body: { ...profile, phone: '(022) 12' },
          })
        ).statusCode,
      ).toBe(400);
    });
  });
});
