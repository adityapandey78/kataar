import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { publishedEvent } from '@test/fixtures.js';
import { createOrganizer, createTestApp, type Organizer, type TestApp } from '@test/support.js';

/**
 * Model-based test: fast-check runs random sequences of place / confirm / release / clock jumps against the real API.
 * A deliberately simple in-memory model predicts every answer, and after each step the API's seat-by-seat
 * availability must match the model. fast-check shrinks any failure to the shortest sequence that breaks.
 */

const STANDING_CAPACITY = 8;
const tinyHall = {
  name: 'Tiny Hall',
  timezone: 'Asia/Kolkata',
  sections: [
    { name: 'Seats', kind: 'reserved', rows: [{ label: 'A', seats: 3 }, { label: 'B', seats: 3 }] },
    { name: 'Standing', kind: 'general_admission', capacity: STANDING_CAPACITY },
  ],
};

type HoldStatus = 'active' | 'confirmed' | 'released' | 'expired';
interface ModelHold {
  id: string;
  seatIds: string[];
  standing: number;
  status: HoldStatus;
  expiresAt: number;
}

/** What the system should look like, written as plainly as possible. */
class Model {
  readonly holds: ModelHold[] = [];
  /** seat id -> the hold whose id is on the seat row, if any */
  readonly seatHolder = new Map<string, ModelHold>();
  readonly soldSeats = new Set<string>();
  standingSold = 0;

  constructor(
    readonly seatIds: string[],
    private readonly clock: () => number,
  ) {}

  isLive(hold: ModelHold): boolean {
    return hold.status === 'active' && this.clock() < hold.expiresAt;
  }

  isSeatFree(seatId: string): boolean {
    if (this.soldSeats.has(seatId)) return false;
    const holder = this.seatHolder.get(seatId);
    return holder === undefined || !this.isLive(holder);
  }

  /** Expired holds keep their standing places until they are reclaimed or released. */
  standingAvailable(): number {
    const held = this.holds.filter((hold) => hold.status === 'active').reduce((sum, hold) => sum + hold.standing, 0);
    return STANDING_CAPACITY - this.standingSold - held;
  }

  free(hold: ModelHold, status: HoldStatus): void {
    for (const [seatId, holder] of this.seatHolder) if (holder === hold) this.seatHolder.delete(seatId);
    hold.status = status;
  }

  reclaimExpired(): number {
    const expired = this.holds.filter((hold) => hold.status === 'active' && !this.isLive(hold));
    for (const hold of expired) this.free(hold, 'expired');
    return expired.length;
  }
}

interface Real {
  eventId: string;
  seatSectionId: string;
  sectionId: string;
  api: Organizer['api'];
  advance: (seconds: number) => void;
}

class PlaceHold implements fc.AsyncCommand<Model, Real> {
  constructor(
    readonly seatIndexes: number[],
    readonly standing: number,
  ) {}

  check = () => true;

  async run(model: Model, real: Real): Promise<void> {
    const seatIds = this.seatIndexes.map((index) => model.seatIds[index] ?? '');
    const body = {
      seatIds,
      generalAdmission: this.standing > 0 ? [{ sectionId: real.sectionId, quantity: this.standing }] : [],
    };
    const res = await real.api('POST', `/v1/events/${real.eventId}/holds`, body);

    const expected = predictPlace(model, seatIds, this.standing);
    assert.equal(res.statusCode === 201 ? 'created' : res.json<{ code: string }>().code, expected);
    if (expected !== 'created') return;

    const created = res.json<{ id: string; expiresAt: string }>();
    const hold: ModelHold = { id: created.id, seatIds, standing: this.standing, status: 'active', expiresAt: Date.parse(created.expiresAt) };
    model.holds.push(hold);
    for (const seatId of seatIds) model.seatHolder.set(seatId, hold);
  }

  toString = () => `place(seats ${this.seatIndexes.join(',') || '-'}, standing ${this.standing})`;
}

function predictPlace(model: Model, seatIds: string[], standing: number): string {
  if (!seatIds.every((seatId) => model.isSeatFree(seatId))) return 'hold.seats_unavailable';
  if (standing <= model.standingAvailable()) return 'created';
  // Looks sold out: the service takes back expired holds and tries once more.
  if (model.reclaimExpired() === 0) return 'hold.sold_out';
  return standing <= model.standingAvailable() ? 'created' : 'hold.sold_out';
}

class ConfirmHold implements fc.AsyncCommand<Model, Real> {
  constructor(readonly pick: number) {}

  check = (model: Readonly<Model>) => model.holds.length > 0;

  async run(model: Model, real: Real): Promise<void> {
    const hold = model.holds[this.pick % model.holds.length] as ModelHold;
    const res = await real.api('POST', `/v1/holds/${hold.id}/confirm`);

    let expected = 'hold.not_active';
    if (hold.status === 'active') expected = model.isLive(hold) ? 'confirmed' : 'hold.expired';
    assert.equal(res.statusCode === 200 ? 'confirmed' : res.json<{ code: string }>().code, expected);
    if (expected !== 'confirmed') return;

    for (const [seatId, holder] of model.seatHolder) {
      if (holder !== hold) continue;
      model.seatHolder.delete(seatId);
      model.soldSeats.add(seatId);
    }
    model.standingSold += hold.standing;
    hold.status = 'confirmed';
  }

  toString = () => `confirm(#${this.pick})`;
}

class ReleaseHold implements fc.AsyncCommand<Model, Real> {
  constructor(readonly pick: number) {}

  check = (model: Readonly<Model>) => model.holds.length > 0;

  async run(model: Model, real: Real): Promise<void> {
    const hold = model.holds[this.pick % model.holds.length] as ModelHold;
    const res = await real.api('DELETE', `/v1/holds/${hold.id}`);

    const expected = hold.status === 'confirmed' ? 'hold.already_confirmed' : 'released';
    assert.equal(res.statusCode === 204 ? 'released' : res.json<{ code: string }>().code, expected);
    if (hold.status === 'active') model.free(hold, 'released');
  }

  toString = () => `release(#${this.pick})`;
}

class AdvanceClock implements fc.AsyncCommand<Model, Real> {
  constructor(readonly seconds: number) {}

  check = () => true;

  run(_model: Model, real: Real): Promise<void> {
    real.advance(this.seconds);
    return Promise.resolve();
  }

  toString = () => `advance(${this.seconds}s)`;
}

async function assertMatchesModel(model: Model, real: Real): Promise<void> {
  const seats = await real.api('GET', `/v1/events/${real.eventId}/seats?sectionId=${real.seatSectionId}`);
  const actual = Object.fromEntries(seats.json<{ seats: { seatId: string; available: boolean }[] }>().seats.map((s) => [s.seatId, s.available]));
  const expected = Object.fromEntries(model.seatIds.map((seatId) => [seatId, model.isSeatFree(seatId)]));
  assert.deepEqual(actual, expected);

  const availability = await real.api('GET', `/v1/events/${real.eventId}/availability`);
  const standing = availability.json<{ sections: { sectionId: string; available: number }[] }>().sections.find(
    (section) => section.sectionId === real.sectionId,
  );
  assert.equal(standing?.available, model.standingAvailable());
}

/** Runs the command, then checks the whole system still matches the model. */
const checkedAfter = (command: fc.AsyncCommand<Model, Real>): fc.AsyncCommand<Model, Real> => ({
  check: (model) => command.check(model),
  run: async (model, real) => {
    await command.run(model, real);
    await assertMatchesModel(model, real);
  },
  toString: () => command.toString(),
});

describe('inventory model-based property test', () => {
  let testApp: TestApp;
  let organizer: Organizer;

  beforeAll(async () => {
    testApp = await createTestApp();
    organizer = await createOrganizer(testApp, 'model');
  });

  afterAll(() => testApp.app.close());

  const commands = fc.commands(
    [
      fc
        .record({ seats: fc.uniqueArray(fc.integer({ min: 0, max: 5 }), { maxLength: 3 }), standing: fc.integer({ min: 0, max: 4 }) })
        .filter((pick) => pick.seats.length + pick.standing > 0)
        .map((pick) => new PlaceHold(pick.seats, pick.standing)),
      fc.nat(30).map((pick) => new ConfirmHold(pick)),
      fc.nat(30).map((pick) => new ReleaseHold(pick)),
      fc.constantFrom(60, 300, 500).map((seconds) => new AdvanceClock(seconds)),
    ],
    { maxCommands: 30 },
  );

  it('agrees with the model for any sequence of holds, confirms, releases and expiries', async () => {
    const run = fc.assert(
      fc.asyncProperty(commands, async (sequence) => {
        const { event, venue } = await publishedEvent(organizer.api, tinyHall);
        const [seatSection, standingSection] = venue.sections;
        const seats = await organizer.api('GET', `/v1/events/${event.id}/seats?sectionId=${seatSection?.id}`);
        const seatIds = seats.json<{ seats: { seatId: string }[] }>().seats.map((seat) => seat.seatId);

        let advanced = 0;
        const real: Real = {
          eventId: event.id,
          seatSectionId: seatSection?.id ?? '',
          sectionId: standingSection?.id ?? '',
          api: organizer.api,
          advance: (seconds) => {
            advanced += seconds;
            testApp.clock.advance(seconds);
          },
        };
        const model = new Model(seatIds, () => testApp.clock.now().getTime());
        try {
          await fc.asyncModelRun(() => ({ model, real }), [...sequence].map(checkedAfter));
        } finally {
          testApp.clock.advance(-advanced);
        }
      }),
      { numRuns: 40 },
    );
    await expect(run).resolves.toBeUndefined();
  });
});
