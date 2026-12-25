import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { publishedEvent, smallTheatre, standingClub } from '@test/fixtures.js';
import { createOrganizer, createTestApp, type Organizer, type TestApp } from '@test/support.js';

/** The answers a racing buyer may get. Anything else (a 500 above all) is a bug. */
const RACE_OUTCOMES = new Set(['created', 'hold.seats_unavailable', 'hold.sold_out', 'busy.retry']);

interface Attempt {
  outcome: string;
  quantity: number;
  seatIds: string[];
}

describe('inventory under concurrent buyers', () => {
  let testApp: TestApp;
  let organizer: Organizer;

  beforeAll(async () => {
    testApp = await createTestApp();
    organizer = await createOrganizer(testApp, 'race');
  });

  afterAll(() => testApp.app.close());

  const race = async (eventId: string, bodies: object[]): Promise<Attempt[]> => {
    const responses = await Promise.all(
      bodies.map((body) => organizer.api('POST', `/v1/events/${eventId}/holds`, body)),
    );
    return responses.map((res) => {
      const json = res.json<{
        code?: string;
        seatIds?: string[];
        generalAdmission?: { quantity: number }[];
      }>();
      return {
        outcome: res.statusCode === 201 ? 'created' : `${json.code ?? `http ${res.statusCode}`}`,
        quantity: json.generalAdmission?.reduce((sum, line) => sum + line.quantity, 0) ?? 0,
        seatIds: res.statusCode === 201 ? (json.seatIds ?? []) : [],
      };
    });
  };

  const available = async (eventId: string): Promise<number> => {
    const res = await organizer.api('GET', `/v1/events/${eventId}/availability`);
    return res
      .json<{ sections: { available: number }[] }>()
      .sections.reduce((sum, section) => sum + section.available, 0);
  };

  it('sells one pair of seats to exactly one of 60 buyers who all want the same pair', async () => {
    const { event, venue } = await publishedEvent(organizer.api, smallTheatre);
    const seats = await organizer.api(
      'GET',
      `/v1/events/${event.id}/seats?sectionId=${venue.sections[0]?.id}`,
    );
    const pair = seats
      .json<{ seats: { seatId: string }[] }>()
      .seats.slice(0, 2)
      .map((seat) => seat.seatId);

    const attempts = await race(
      event.id,
      Array.from({ length: 60 }, () => ({ seatIds: pair })),
    );

    expect(attempts.filter((attempt) => attempt.outcome === 'created')).toHaveLength(1);
    expect(attempts.every((attempt) => RACE_OUTCOMES.has(attempt.outcome))).toBe(true);
  });

  it('never gives the same seat to two buyers when 200 buyers grab random pairs of 10 seats', async () => {
    const { event, venue } = await publishedEvent(organizer.api, smallTheatre);
    const seats = await organizer.api(
      'GET',
      `/v1/events/${event.id}/seats?sectionId=${venue.sections[0]?.id}`,
    );
    const seatIds = seats.json<{ seats: { seatId: string }[] }>().seats.map((seat) => seat.seatId);
    const randomPair = () => {
      const first = Math.floor(Math.random() * seatIds.length);
      const second =
        (first + 1 + Math.floor(Math.random() * (seatIds.length - 1))) % seatIds.length;
      return [seatIds[first], seatIds[second]];
    };

    const attempts = await race(
      event.id,
      Array.from({ length: 200 }, () => ({ seatIds: randomPair() })),
    );

    const heldSeats = attempts.flatMap((attempt) => attempt.seatIds);
    expect(new Set(heldSeats).size).toBe(heldSeats.length);
    expect(attempts.every((attempt) => RACE_OUTCOMES.has(attempt.outcome))).toBe(true);
    // Floor (300 standing places) is untouched, so the seat count is the only change.
    expect(await available(event.id)).toBe(10 - heldSeats.length + 300);
  });

  it('never oversells standing places when 400 buyers want 1 to 4 places of 300', async () => {
    const { event, venue } = await publishedEvent(organizer.api, standingClub(300));
    const sectionId = venue.sections[0]?.id;

    const attempts = await race(
      event.id,
      Array.from({ length: 400 }, (_, index) => ({
        generalAdmission: [{ sectionId, quantity: (index % 4) + 1 }],
      })),
    );

    const sold = attempts
      .filter((attempt) => attempt.outcome === 'created')
      .reduce((sum, attempt) => sum + attempt.quantity, 0);
    expect(sold).toBeLessThanOrEqual(300);
    expect(sold).toBeGreaterThan(290);
    expect(await available(event.id)).toBe(300 - sold);
    expect(attempts.every((attempt) => RACE_OUTCOMES.has(attempt.outcome))).toBe(true);
  });

  it('serves everybody when buyers name the same two sections in opposite order', async () => {
    const hall = {
      name: 'Two floors',
      timezone: 'Asia/Kolkata',
      sections: ['Floor', 'Balcony'].map((name) => ({
        name,
        kind: 'general_admission',
        capacity: 200,
      })),
    };
    const { event, venue } = await publishedEvent(organizer.api, hall);
    const lines = venue.sections.map(({ id }) => ({ sectionId: id, quantity: 1 }));

    const attempts = await race(
      event.id,
      Array.from({ length: 80 }, (_, index) => ({
        generalAdmission: index % 2 === 0 ? lines : lines.toReversed(),
      })),
    );

    expect(attempts.filter(({ outcome }) => outcome !== 'created')).toEqual([]);
    expect(await available(event.id)).toBe(400 - 160);
  });

  it('confirms a hold exactly once when 20 confirms arrive together', async () => {
    const { event, venue } = await publishedEvent(organizer.api, standingClub(10));
    const hold = await organizer.api('POST', `/v1/events/${event.id}/holds`, {
      generalAdmission: [{ sectionId: venue.sections[0]?.id, quantity: 2 }],
    });
    const holdId = hold.json<{ id: string }>().id;

    const responses = await Promise.all(
      Array.from({ length: 20 }, () => organizer.api('POST', `/v1/holds/${holdId}/confirm`)),
    );

    expect(responses.map((res) => res.statusCode)).toEqual(Array.from({ length: 20 }, () => 200));
    // All of them hear of the one booking that there is
    expect(new Set(responses.map((res) => res.json<{ id: string }>().id)).size).toBe(1);
    expect(await available(event.id)).toBe(8);
  });
});
