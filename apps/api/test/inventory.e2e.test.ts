import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  eventFor,
  type PublishedEvent,
  publishedEvent,
  smallTheatre,
  standingClub,
  type VenueResponse,
} from '@test/fixtures.js';
import {
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  ownerQuery,
  pgCode,
  type TestApp,
} from '@test/support.js';

interface SectionAvailability {
  sectionId: string;
  kind: string;
  capacity: number;
  available: number;
}
interface Seat {
  seatId: string;
  rowLabel: string;
  seatNumber: number;
  available: boolean;
}
interface Hold {
  id: string;
  status: string;
  expiresAt: string;
  totalMinor: number;
  currency: string;
  seatIds: string[];
  generalAdmission: { sectionId: string; quantity: number }[];
}

const stalls = ({ venue }: PublishedEvent) => venue.sections[0]?.id ?? '';
const floor = ({ venue }: PublishedEvent) => venue.sections[1]?.id ?? '';

describe('inventory: availability, holds, confirm, release (e2e)', () => {
  let testApp: TestApp;
  let organizer: Organizer;

  beforeAll(async () => {
    testApp = await createTestApp();
    organizer = await createOrganizer(testApp, 'inventory');
  });

  afterAll(() => testApp.app.close());

  const theatre = () => publishedEvent(organizer.api, smallTheatre);

  const availability = async (eventId: string): Promise<Record<string, number>> => {
    const res = await organizer.api('GET', `/v1/events/${eventId}/availability`);
    expect(res.statusCode).toBe(200);
    const { sections } = res.json<{ sections: SectionAvailability[] }>();
    return Object.fromEntries(sections.map((section) => [section.sectionId, section.available]));
  };

  const seatsOf = async (eventId: string, sectionId: string): Promise<Seat[]> => {
    const res = await organizer.api('GET', `/v1/events/${eventId}/seats?sectionId=${sectionId}`);
    expect(res.statusCode).toBe(200);
    return res.json<{ seats: Seat[] }>().seats;
  };

  const seatIds = async (event: PublishedEvent, count: number): Promise<string[]> => {
    return (await seatsOf(event.event.id, stalls(event)))
      .slice(0, count)
      .map((seat) => seat.seatId);
  };

  const placeHold = (eventId: string, body: object) =>
    organizer.api('POST', `/v1/events/${eventId}/holds`, body);

  describe('stocking on publish', () => {
    it('makes every seat and standing place available when the event goes on sale', async () => {
      const event = await theatre();

      expect(await availability(event.event.id)).toEqual({
        [stalls(event)]: 10,
        [floor(event)]: 300,
      });
      const seats = await seatsOf(event.event.id, stalls(event));
      expect(seats).toHaveLength(10);
      expect(seats[0]).toMatchObject({ rowLabel: 'A', seatNumber: 1, available: true });
    });

    it('refuses holds on an event that is not on sale yet', async () => {
      const venue = (await organizer.api('POST', '/v1/venues', smallTheatre)).json<VenueResponse>();
      const draft = (await organizer.api('POST', '/v1/events', eventFor(venue))).json<{
        id: string;
      }>();

      const res = await placeHold(draft.id, {
        generalAdmission: [{ sectionId: venue.sections[1]?.id, quantity: 1 }],
      });
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: 'hold.event_not_on_sale' });
    });
  });

  describe('holding', () => {
    it('holds reserved seats and standing places together, priced in minor units', async () => {
      const event = await theatre();
      const seats = await seatIds(event, 2);

      const res = await placeHold(event.event.id, {
        seatIds: seats,
        generalAdmission: [{ sectionId: floor(event), quantity: 3 }],
      });

      expect(res.statusCode).toBe(201);
      const hold = res.json<Hold>();
      expect(hold).toMatchObject({
        status: 'active',
        totalMinor: 2 * 250_000 + 3 * 99_900,
        bookingFeeMinor: 2 * 8_850 + 3 * 3_536,
        currency: 'INR',
      });
      expect(hold.seatIds).toEqual(seats.toSorted());
      expect(hold.generalAdmission).toEqual([{ sectionId: floor(event), quantity: 3 }]);
      expect(new Date(hold.expiresAt).getTime() - Date.now()).toBeGreaterThan(470_000);
      expect(await availability(event.event.id)).toEqual({
        [stalls(event)]: 8,
        [floor(event)]: 297,
      });
    });

    it('refuses a seat someone else holds, naming the seat', async () => {
      const event = await theatre();
      const [first, second] = await seatIds(event, 2);
      await placeHold(event.event.id, { seatIds: [first] });

      const res = await placeHold(event.event.id, { seatIds: [first, second] });

      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({
        code: 'hold.seats_unavailable',
        details: { seatIds: [first] },
      });
      expect(await availability(event.event.id)).toMatchObject({ [stalls(event)]: 9 });
    });

    it('refuses more standing places than remain', async () => {
      const event = await publishedEvent(organizer.api, standingClub(4));
      const section = event.venue.sections[0]?.id;
      expect(
        (
          await placeHold(event.event.id, {
            generalAdmission: [{ sectionId: section, quantity: 3 }],
          })
        ).statusCode,
      ).toBe(201);

      const res = await placeHold(event.event.id, {
        generalAdmission: [{ sectionId: section, quantity: 2 }],
      });

      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: 'hold.sold_out', details: { sectionId: section } });
    });

    it.each([
      ['a seat from another event', 'seat', 'hold.unknown_seat'],
      ['a reserved section asked for as standing', 'reserved-section', 'hold.unknown_section'],
    ])('refuses %s with 422', async (_case, kind, code) => {
      const event = await theatre();
      const other = await theatre();
      const body =
        kind === 'seat'
          ? { seatIds: await seatIds(other, 1) }
          : { generalAdmission: [{ sectionId: stalls(event), quantity: 1 }] };

      const res = await placeHold(event.event.id, body);
      expect(res.statusCode).toBe(422);
      expect(res.json()).toMatchObject({ code });
    });

    it('enforces the per-hold ticket limit', async () => {
      const event = await theatre();
      const res = await placeHold(event.event.id, {
        generalAdmission: [{ sectionId: floor(event), quantity: 11 }],
      });

      expect(res.statusCode).toBe(422);
      expect(res.json()).toMatchObject({ code: 'hold.too_many_tickets' });
    });

    it.each([
      ['a non-uuid seat id', { seatIds: ['seat-1'] }],
      [
        'a negative quantity',
        { generalAdmission: [{ sectionId: '0195f1d6-1b9c-7000-8000-000000000000', quantity: -1 }] },
      ],
      ['an extra field', { seatIds: [], price: 1 }],
    ])('rejects %s with 400', async (_case, body) => {
      const event = await theatre();
      expect((await placeHold(event.event.id, body)).statusCode).toBe(400);
    });

    it('returns the same hold when a retry repeats the Idempotency-Key', async () => {
      const event = await theatre();
      const body = { generalAdmission: [{ sectionId: floor(event), quantity: 2 }] };
      const send = () =>
        organizer.api('POST', `/v1/events/${event.event.id}/holds`, body, {
          'idempotency-key': `hold-${event.event.id}`,
        });

      const first = await send();
      const retry = await send();

      expect(retry.headers['idempotent-replayed']).toBe('true');
      expect(retry.json<Hold>().id).toBe(first.json<Hold>().id);
      expect(await availability(event.event.id)).toMatchObject({ [floor(event)]: 298 });
    });
  });

  describe('confirming', () => {
    it('turns a hold into a booking and sells its seats and places', async () => {
      const event = await theatre();
      const seats = await seatIds(event, 2);
      const hold = (
        await placeHold(event.event.id, {
          seatIds: seats,
          generalAdmission: [{ sectionId: floor(event), quantity: 1 }],
        })
      ).json<Hold>();

      const res = await organizer.api('POST', `/v1/holds/${hold.id}/confirm`);

      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({
        holdId: hold.id,
        eventId: event.event.id,
        totalMinor: hold.totalMinor,
        currency: 'INR',
        seatIds: seats.toSorted(),
        generalAdmission: [{ sectionId: floor(event), quantity: 1 }],
      });
      expect((await organizer.api('POST', `/v1/holds/${hold.id}/confirm`)).json()).toEqual(
        res.json(),
      );
      expect(await availability(event.event.id)).toEqual({
        [stalls(event)]: 8,
        [floor(event)]: 299,
      });
    });

    it('lets a sold seat point only at a booking that exists', async () => {
      const event = await theatre();
      const [seatId] = await seatIds(event, 1);

      const madeUp = ownerQuery(
        "update event_seats set status = 'sold', booking_id = $1 where event_id = $2 and seat_id = $3",
        [randomUUID(), event.event.id, seatId],
      );

      await expect(madeUp.catch(pgCode)).resolves.toBe('23503');
    });

    it('records the booking in the audit trail', async () => {
      const event = await theatre();
      const hold = (
        await placeHold(event.event.id, { seatIds: await seatIds(event, 1) })
      ).json<Hold>();
      const booking = (await organizer.api('POST', `/v1/holds/${hold.id}/confirm`)).json<{
        id: string;
      }>();

      const audit = (await organizer.owner.request('GET', '/v1/audit-events?limit=100')).json<{
        data: { action: string; target: { id: string } | null }[];
      }>();
      expect(
        audit.data.filter((entry) => entry.target?.id === booking.id).map((entry) => entry.action),
      ).toEqual(['booking.created']);
    });
  });

  describe('releasing', () => {
    it('gives the seats and places back, and a repeated release changes nothing', async () => {
      const event = await theatre();
      const hold = (
        await placeHold(event.event.id, {
          seatIds: await seatIds(event, 2),
          generalAdmission: [{ sectionId: floor(event), quantity: 4 }],
        })
      ).json<Hold>();

      expect((await organizer.api('DELETE', `/v1/holds/${hold.id}`)).statusCode).toBe(204);
      expect((await organizer.api('DELETE', `/v1/holds/${hold.id}`)).statusCode).toBe(204);
      expect(await availability(event.event.id)).toEqual({
        [stalls(event)]: 10,
        [floor(event)]: 300,
      });
      expect((await organizer.api('POST', `/v1/holds/${hold.id}/confirm`)).json()).toMatchObject({
        code: 'hold.not_active',
      });
    });

    it('refuses to release a confirmed hold', async () => {
      const event = await theatre();
      const hold = (
        await placeHold(event.event.id, { seatIds: await seatIds(event, 1) })
      ).json<Hold>();
      await organizer.api('POST', `/v1/holds/${hold.id}/confirm`);

      const res = await organizer.api('DELETE', `/v1/holds/${hold.id}`);
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: 'hold.already_confirmed' });
    });
  });

  describe('expiry', () => {
    it('frees an expired hold’s seats for the next buyer and refuses to confirm the old hold', async () => {
      const event = await theatre();
      const [seat] = await seatIds(event, 1);
      const stale = (await placeHold(event.event.id, { seatIds: [seat] })).json<Hold>();

      testApp.clock.advance(481);
      try {
        const fresh = await placeHold(event.event.id, { seatIds: [seat] });
        expect(fresh.statusCode).toBe(201);

        const res = await organizer.api('POST', `/v1/holds/${stale.id}/confirm`);
        expect(res.statusCode).toBe(409);
        expect(res.json()).toMatchObject({ code: 'hold.expired' });
        // Releasing the stale hold must not free the seat the new hold now owns.
        await organizer.api('DELETE', `/v1/holds/${stale.id}`);
        expect(await availability(event.event.id)).toMatchObject({ [stalls(event)]: 9 });
      } finally {
        testApp.clock.advance(-481);
      }
    });

    it('takes back standing places from expired holds when a section looks sold out', async () => {
      const event = await publishedEvent(organizer.api, standingClub(4));
      const section = event.venue.sections[0]?.id;
      await placeHold(event.event.id, { generalAdmission: [{ sectionId: section, quantity: 4 }] });

      testApp.clock.advance(481);
      try {
        const res = await placeHold(event.event.id, {
          generalAdmission: [{ sectionId: section, quantity: 4 }],
        });
        expect(res.statusCode).toBe(201);
      } finally {
        testApp.clock.advance(-481);
      }
    });
  });

  describe('clock skew between API instances', () => {
    it('refuses to confirm a hold whose seat another instance already gave to a new buyer', async () => {
      const event = await theatre();
      const [seat] = await seatIds(event, 1);
      const stale = (await placeHold(event.event.id, { seatIds: [seat] })).json<Hold>();

      // One instance's clock runs ahead: it sees the hold as expired and sells the seat again.
      testApp.clock.advance(481);
      const fresh = await placeHold(event.event.id, { seatIds: [seat] });
      testApp.clock.advance(-481);
      expect(fresh.statusCode).toBe(201);

      // Another instance still thinks the old hold is live. It must not sell a booking without the seat.
      const res = await organizer.api('POST', `/v1/holds/${stale.id}/confirm`);
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: 'hold.expired' });
    });
  });

  describe('permissions', () => {
    it('lets a plain member see availability but not place, confirm or release holds', async () => {
      const event = await theatre();
      const hold = (
        await placeHold(event.event.id, { seatIds: await seatIds(event, 1) })
      ).json<Hold>();
      const member = await inviteMember(testApp, organizer);

      expect(
        (await member.request('GET', `/v1/events/${event.event.id}/availability`)).statusCode,
      ).toBe(200);
      const body = { generalAdmission: [{ sectionId: floor(event), quantity: 1 }] };
      expect(
        (await member.request('POST', `/v1/events/${event.event.id}/holds`, { body })).statusCode,
      ).toBe(403);
      expect((await member.request('POST', `/v1/holds/${hold.id}/confirm`)).statusCode).toBe(403);
      expect((await member.request('DELETE', `/v1/holds/${hold.id}`)).statusCode).toBe(403);
    });
  });

  describe('tenancy', () => {
    it("keeps another organization away from this organization's inventory and holds", async () => {
      const event = await theatre();
      const hold = (
        await placeHold(event.event.id, { seatIds: await seatIds(event, 1) })
      ).json<Hold>();
      const rival = await createOrganizer(testApp, 'rival-inv');

      expect((await rival.api('GET', `/v1/events/${event.event.id}/availability`)).statusCode).toBe(
        404,
      );
      expect(
        (await rival.api('POST', `/v1/events/${event.event.id}/holds`, { seatIds: hold.seatIds }))
          .statusCode,
      ).toBe(404);
      expect((await rival.api('POST', `/v1/holds/${hold.id}/confirm`)).statusCode).toBe(404);
      expect((await rival.api('DELETE', `/v1/holds/${hold.id}`)).statusCode).toBe(404);
    });
  });
});
