import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddedDates, EventSetup, Json, ShowList } from '@kataar/shared';
import { eventFor, smallTheatre, standingClub, type VenueResponse } from '@test/fixtures.js';
import {
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  ownerQuery,
  type TestApp,
} from '@test/support.js';

type Setup = Json<EventSetup>;

describe('an event on several dates (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;
  let theatre: VenueResponse;

  /** For every date that is still to come. */
  const all = '?dates=coming';
  /** The `week`-th Saturday from 5 January 2030, at an hour in India. */
  const saturday = (week: number, time = '19:30') =>
    new Date(Date.parse(`2030-01-05T${time}:00+05:30`) + week * 7 * 86_400_000).toISOString();
  const send = async (method: 'POST' | 'PUT', path: string, body: object = {}, by = organizer) => {
    const answer = await by.api(method, `/v1/events${path}`, body);
    return {
      http: answer.statusCode,
      code: answer.json<{ code?: string }>().code,
      body: answer.json<Setup>(),
    };
  };
  const read = async (id: string) => (await organizer.api('GET', `/v1/events/${id}`)).json<Setup>();
  const datesOf = async (seriesId: string) =>
    Promise.all(
      (
        await ownerQuery<{ id: string }>(
          'select id from events where series_id = $1 order by starts_at',
          [seriesId],
        )
      ).map(({ id }) => read(id)),
    );
  const createSeries = async (weeks: number, more: Record<string, unknown> = {}) => {
    const moreDates = Array.from({ length: weeks - 1 }, (_, i) => ({
      startsAt: saturday(i + 1),
      endsAt: saturday(i + 1, '22:00'),
    }));
    const made = await send(
      'POST',
      '',
      eventFor(theatre, {
        name: 'Fort Trek',
        startsAt: saturday(0),
        endsAt: saturday(0, '22:00'),
        moreDates,
        ...more,
      }),
    );
    expect(made.http).toBe(201);
    return made.body;
  };

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'series');
    theatre = (await organizer.api('POST', '/v1/venues', smallTheatre)).json<VenueResponse>();
  });
  afterAll(() => t.app.close());

  describe('is made', () => {
    it('in one go, typed once: each date is an event of its own with the same prices', async () => {
      const first = await createSeries(12, {
        description: 'Up before the sun.',
        type: 'treks',
        languages: ['hi'],
        salesOpenAt: '2030-01-01T06:30:00.000Z',
      });
      expect(first).toMatchObject({ seriesId: first.id, isPass: false, status: 'draft' });
      const dates = await datesOf(first.id);
      expect(dates.map(({ startsAt }) => startsAt)).toEqual(
        Array.from({ length: 12 }, (_, week) => saturday(week)),
      );
      for (const date of dates) {
        expect(date).toMatchObject({
          seriesId: first.id,
          description: 'Up before the sun.',
          type: 'treks',
          languages: ['hi'],
          salesOpenAt: '2030-01-01T06:30:00.000Z',
          status: 'draft',
        });
        expect(
          date.ticketTypes.map(({ name, priceMinor, sectionIds }) => ({
            name,
            priceMinor,
            sectionIds,
          })),
        ).toEqual(
          first.ticketTypes.map(({ name, priceMinor, sectionIds }) => ({
            name,
            priceMinor,
            sectionIds,
          })),
        );
      }
      // What their drawn poster is made of
      expect(new Set(dates.map(({ id }) => id.slice(-12))).size).toBe(1);
      expect(
        new Set(dates.flatMap(({ ticketTypes }) => ticketTypes.map(({ id }) => id))).size,
      ).toBe(24);
    });

    it('from an event that exists, on sale too, and the new dates are drafts', async () => {
      const single = (await send('POST', '', eventFor(theatre, { startsAt: saturday(0) }))).body;
      expect(single.seriesId).toBeNull();
      await send('POST', `/${single.id}/publish`);
      const answer = await organizer.api('POST', `/v1/events/${single.id}/dates`, {
        dates: [
          { startsAt: saturday(2) },
          { startsAt: saturday(1), doorsAt: saturday(1, '19:00') },
        ],
      });
      expect(answer.statusCode).toBe(201);
      const { seriesId, added } = answer.json<Json<AddedDates>>();
      expect(seriesId).toBe(single.id);
      expect(added.map(({ startsAt }) => startsAt)).toEqual([saturday(1), saturday(2)]);
      const dates = await datesOf(single.id);
      expect(dates.map(({ status }) => status)).toEqual(['on_sale', 'draft', 'draft']);
      expect(dates.map(({ doorsAt }) => doorsAt)).toEqual([null, saturday(1, '19:00'), null]);
      // To the series, whichever of its dates is asked
      const later = await organizer.api('POST', `/v1/events/${dates[2]!.id}/dates`, {
        dates: [{ startsAt: saturday(3) }],
      });
      expect(later.json<Json<AddedDates>>().seriesId).toBe(single.id);
    });

    it('with 60 coming dates at most, two at once included, and never the same one twice', async () => {
      const { id } = (await send('POST', '', eventFor(theatre, { startsAt: saturday(0) }))).body;
      const weeks = (from: number, n: number) => ({
        dates: Array.from({ length: n }, (_, i) => ({ startsAt: saturday(from + i) })),
      });
      const both = await Promise.all([
        send('POST', `/${id}/dates`, weeks(1, 40)),
        send('POST', `/${id}/dates`, weeks(41, 40)),
      ]);
      expect(both.map(({ http, code }) => code ?? http).toSorted()).toEqual([
        201,
        'series.too_many_dates',
      ]);
      expect(
        await send('POST', `/${id}/dates`, { dates: [{ startsAt: saturday(0) }] }),
      ).toMatchObject({ http: 422, code: 'series.same_start' });
      expect(await datesOf(id)).toHaveLength(41);

      // Also when each asks another date of the series
      const series = await createSeries(2);
      const [first, second] = await datesOf(series.id);
      const apart = await Promise.all([
        send('POST', `/${first!.id}/dates`, weeks(2, 35)),
        send('POST', `/${second!.id}/dates`, weeks(40, 35)),
      ]);
      expect(apart.map(({ http, code }) => code ?? http).toSorted()).toEqual([
        201,
        'series.too_many_dates',
      ]);
    });

    it('and what a further date leaves out is as far from its start as on the first', async () => {
      const first = await createSeries(1, {
        doorsAt: saturday(0, '19:00'),
        salesEndAt: saturday(0, '18:00'),
      });
      await send('POST', `/${first.id}/dates`, {
        dates: [{ startsAt: saturday(1) }, { startsAt: saturday(2), endsAt: null }],
      });
      const [, second, third] = await datesOf(first.id);
      expect(second).toMatchObject({
        endsAt: saturday(1, '22:00'),
        doorsAt: saturday(1, '19:00'),
        salesEndAt: saturday(1, '18:00'),
      });
      expect(third).toMatchObject({ endsAt: null, doorsAt: saturday(2, '19:00') });
    });

    it('not at all when one of the dates cannot be', async () => {
      const count = async () =>
        Number(
          (
            await ownerQuery<{ n: string }>('select count(*) as n from events where org_id = $1', [
              organizer.orgId,
            ])
          )[0]!.n,
        );
      const before = await count();
      const moreDates = [{ startsAt: saturday(1) }, { startsAt: '2020-01-01T10:00:00.000Z' }];
      expect(
        await send('POST', '', eventFor(theatre, { startsAt: saturday(0), moreDates })),
      ).toMatchObject({ http: 422, code: 'event.starts_in_past' });
      expect(
        await send(
          'POST',
          '',
          eventFor(theatre, {
            startsAt: saturday(0),
            moreDates: Array.from({ length: 60 }, (_, i) => ({ startsAt: saturday(i + 1) })),
          }),
        ),
      ).toMatchObject({ http: 400 });
      expect(await count()).toBe(before);
    });

    it('for nobody else, and by nobody who may only look', async () => {
      const { id } = await createSeries(2);
      const stranger = await createOrganizer(t, 'series-stranger');
      expect(
        (await send('POST', `/${id}/dates`, { dates: [{ startsAt: saturday(5) }] }, stranger)).http,
      ).toBe(404);
      const guard = await inviteMember(t, organizer);
      expect(
        (
          await guard.request('POST', `/v1/events/${id}/dates`, {
            body: { dates: [{ startsAt: saturday(5) }] },
          })
        ).statusCode,
      ).toBe(403);
    });
  });

  describe('is changed', () => {
    it('one date alone, or all that are still to come', async () => {
      const first = await createSeries(3);
      const [, second, third] = await datesOf(first.id);
      await send('PUT', `/${second!.id}/description`, { description: 'Only on the second.' });
      expect((await datesOf(first.id)).map(({ description }) => description)).toEqual([
        null,
        'Only on the second.',
        null,
      ]);
      await send('PUT', `/${third!.id}/description${all}`, { description: 'On all of them.' });
      expect(new Set((await datesOf(first.id)).map(({ description }) => description))).toEqual(
        new Set(['On all of them.']),
      );
      await send('PUT', `/${first.id}/type${all}`, { type: 'treks' });
      await send('PUT', `/${first.id}/rules${all}`, {
        minAge: 12,
        languages: ['en'],
        terms: 'Good shoes.',
      });
      await send('PUT', `/${first.id}/explore${all}`, { onExplore: false });
      for (const date of await datesOf(first.id)) {
        expect(date).toMatchObject({
          type: 'treks',
          minAge: 12,
          languages: ['en'],
          terms: 'Good shoes.',
          onExplore: false,
        });
      }
    });

    it('with an entry in the record of every date', async () => {
      const first = await createSeries(3);
      await send('PUT', `/${first.id}/description${all}`, { description: 'New words' });
      const entries = await ownerQuery<{ target_id: string }>(
        "select target_id from audit_events where org_id = $1 and action = 'event.description_changed' and target_id in (select id::text from events where series_id = $2)",
        [organizer.orgId, first.id],
      );
      expect(new Set(entries.map(({ target_id }) => target_id)).size).toBe(3);
    });

    it('a draft with its time and prices: dates at the same time of day go along, each on its own day', async () => {
      const first = await createSeries(3);
      const [, , third] = await datesOf(first.id);
      const { ticketTypes } = eventFor(theatre);
      const dearer = ticketTypes.map((type) => ({ ...type, priceMinor: type.priceMinor + 5_000 }));
      const changed = await send(
        'PUT',
        `/${third!.id}${all}`,
        eventFor(theatre, {
          name: 'Fort Trek, early',
          startsAt: saturday(2, '06:00'),
          endsAt: saturday(2, '09:00'),
          ticketTypes: dearer,
          version: third!.version,
        }),
      );
      expect(changed.http).toBe(200);
      const dates = await datesOf(first.id);
      expect(dates.map(({ startsAt, endsAt }) => [startsAt, endsAt])).toEqual(
        [0, 1, 2].map((week) => [saturday(week, '06:00'), saturday(week, '09:00')]),
      );
      for (const date of dates) {
        expect(date.name).toBe('Fort Trek, early');
        expect(date.ticketTypes.map(({ priceMinor }) => priceMinor)).toEqual(
          dearer.map(({ priceMinor }) => priceMinor),
        );
      }
    });

    it('a draft with two shows a day: the other show keeps its times, and has the new venue and name', async () => {
      const club = (
        await organizer.api('POST', '/v1/venues', { ...smallTheatre, name: 'The other hall' })
      ).json<VenueResponse>();
      const first = await createSeries(2, {
        moreDates: [
          { startsAt: saturday(0, '16:00'), endsAt: saturday(0, '18:00') },
          { startsAt: saturday(1), endsAt: saturday(1, '22:00') },
        ],
      });
      await send(
        'PUT',
        `/${first.id}${all}`,
        eventFor(club, {
          name: 'Elsewhere',
          startsAt: saturday(0, '20:00'),
          endsAt: saturday(0, '23:00'),
          endIsGuess: true,
          maxTicketsPerPerson: 10,
        }),
      );
      const dates = await datesOf(first.id);
      expect(dates.map(({ endIsGuess }) => endIsGuess)).toEqual([false, true, true]);
      expect(dates.map(({ startsAt, endsAt }) => [startsAt, endsAt])).toEqual([
        [saturday(0, '16:00'), saturday(0, '18:00')],
        [saturday(0, '20:00'), saturday(0, '23:00')],
        [saturday(1, '20:00'), saturday(1, '23:00')],
      ]);
      for (const date of dates) {
        expect(date).toMatchObject({
          name: 'Elsewhere',
          venueId: club.id,
          maxTicketsPerPerson: 10,
        });
      }
    });

    it('a draft, and what is on sale already keeps its name, start and prices', async () => {
      const first = await createSeries(3);
      await send('POST', `/${first.id}/publish`);
      const [, second, third] = await datesOf(first.id);
      const { ticketTypes } = eventFor(theatre);
      const dearer = ticketTypes.map((type) => ({ ...type, priceMinor: 99_900 }));
      expect(
        (
          await send(
            'PUT',
            `/${third!.id}${all}`,
            eventFor(theatre, {
              name: 'Later',
              startsAt: saturday(2, '10:00'),
              ticketTypes: dearer,
            }),
          )
        ).http,
      ).toBe(200);
      const [sold, changed] = await datesOf(first.id);
      expect(sold).toMatchObject({ name: 'Fort Trek', startsAt: saturday(0) });
      expect(sold!.ticketTypes.map(({ priceMinor }) => priceMinor)).toEqual(
        first.ticketTypes.map(({ priceMinor }) => priceMinor),
      );
      expect(changed).toMatchObject({
        id: second!.id,
        name: 'Later',
        startsAt: saturday(1, '10:00'),
      });
    });

    it('one date alone, but never onto the start of another', async () => {
      const first = await createSeries(2);
      const [, second] = await datesOf(first.id);
      expect(
        await send('PUT', `/${second!.id}`, eventFor(theatre, { startsAt: saturday(0) })),
      ).toMatchObject({ http: 422, code: 'series.same_start' });
      expect((await read(second!.id)).startsAt).toBe(saturday(1));
    });

    it('goes on sale together, with places of its own for each date', async () => {
      const first = await createSeries(3);
      expect(await send('POST', `/${first.id}/publish${all}`)).toMatchObject({
        http: 200,
        body: { status: 'on_sale' },
      });
      const dates = await datesOf(first.id);
      expect(dates.map(({ status }) => status)).toEqual(['on_sale', 'on_sale', 'on_sale']);
      const hold = await organizer.api('POST', `/v1/events/${dates[1]!.id}/holds`, {
        seatIds: [],
        generalAdmission: [{ sectionId: theatre.sections[1]!.id, quantity: 4 }],
      });
      expect(hold.statusCode).toBe(201);
      const left = async (id: string) =>
        (await organizer.api('GET', `/v1/events/${id}/availability`))
          .json<{ sections: { sectionId: string; available: number }[] }>()
          .sections.find(({ sectionId }) => sectionId === theatre.sections[1]!.id)?.available;
      expect(await Promise.all(dates.map(({ id }) => left(id)))).toEqual([300, 296, 300]);
    });

    it('closes and opens again together, and what is still a draft stays one', async () => {
      const first = await createSeries(3);
      const [, second, third] = await datesOf(first.id);
      await send('POST', `/${first.id}/publish`);
      await send('POST', `/${second!.id}/publish`);
      expect((await send('POST', `/${first.id}/close${all}`)).http).toBe(200);
      expect((await datesOf(first.id)).map(({ status }) => status)).toEqual([
        'closed',
        'closed',
        'draft',
      ]);
      await send('POST', `/${second!.id}/reopen${all}`);
      expect((await datesOf(first.id)).map(({ status }) => status)).toEqual([
        'on_sale',
        'on_sale',
        'draft',
      ]);
      expect((await read(third!.id)).status).toBe('draft');
    });

    it('says when it ends, and when sales open, for all at once', async () => {
      const first = await createSeries(3, {
        salesOpenAt: '2029-12-01T06:30:00.000Z',
        endIsGuess: true,
      });
      await send('POST', `/${first.id}/publish${all}`);
      await send('PUT', `/${first.id}/end${all}`, { endsAt: saturday(0, '23:00') });
      await send('PUT', `/${first.id}/opening${all}`, {
        salesOpenAt: '2029-12-02T06:30:00.000Z',
        waitingRoom: true,
      });
      expect(
        (await datesOf(first.id)).map(({ endsAt, endIsGuess, salesOpenAt, waitingRoom }) => ({
          endsAt,
          endIsGuess,
          salesOpenAt,
          waitingRoom,
        })),
      ).toEqual(
        [0, 1, 2].map((week) => ({
          endsAt: saturday(week, '23:00'),
          endIsGuess: false,
          salesOpenAt: '2029-12-02T06:30:00.000Z',
          waitingRoom: true,
        })),
      );
    });

    it('and a date that was settled before stays as it is, while the others go along', async () => {
      const first = await createSeries(3, {
        salesOpenAt: '2029-12-01T06:30:00.000Z',
        endIsGuess: true,
      });
      await send('POST', `/${first.id}/publish${all}`);
      const [, second] = await datesOf(first.id);
      await send('PUT', `/${second!.id}/end`, { endsAt: saturday(1, '21:00') });
      await ownerQuery("update events set sales_open_at = now() - interval '1 day' where id = $1", [
        second!.id,
      ]);
      expect(
        (await send('PUT', `/${first.id}/end${all}`, { endsAt: saturday(0, '23:00') })).http,
      ).toBe(200);
      expect(
        (
          await send('PUT', `/${first.id}/opening${all}`, {
            salesOpenAt: '2029-12-02T06:30:00.000Z',
            waitingRoom: true,
          })
        ).http,
      ).toBe(200);
      const dates = await datesOf(first.id);
      expect(dates.map(({ endsAt }) => endsAt)).toEqual([
        saturday(0, '23:00'),
        saturday(1, '21:00'),
        saturday(2, '23:00'),
      ]);
      expect(dates.map(({ waitingRoom }) => waitingRoom)).toEqual([true, false, true]);
    });

    it('leaves dates alone that are over', async () => {
      const first = await createSeries(3);
      await ownerQuery(
        "update events set starts_at = now() - interval '9 days', ends_at = now() - interval '8 days' where id = $1",
        [first.id],
      );
      const [, second] = await datesOf(first.id);
      await send('PUT', `/${second!.id}/description${all}`, { description: 'From now on.' });
      expect((await datesOf(first.id)).map(({ description }) => description)).toEqual([
        null,
        'From now on.',
        'From now on.',
      ]);
    });
  });

  describe('sells fewer places than the venue has', () => {
    const floor = () => theatre.sections[1]!.id;

    it('in a standing section, on every date', async () => {
      const first = await createSeries(2, { sectionLimits: [{ sectionId: floor(), places: 20 }] });
      expect(first.sectionLimits).toEqual([{ sectionId: floor(), places: 20 }]);
      await send('POST', `/${first.id}/publish?dates=coming`);
      for (const { id, sectionLimits } of await datesOf(first.id)) {
        expect(sectionLimits).toEqual([{ sectionId: floor(), places: 20 }]);
        const sales = (await organizer.api('GET', `/v1/events/${id}/sales`)).json<{
          show: { capacity: number; available: number };
        }>();
        expect(sales.show).toMatchObject({ capacity: 30, available: 30 });
        const hold = (quantity: number) =>
          organizer.api('POST', `/v1/events/${id}/holds`, {
            seatIds: [],
            generalAdmission: [{ sectionId: floor(), quantity }],
          });
        expect((await hold(10)).statusCode).toBe(201);
        expect((await hold(10)).statusCode).toBe(201);
        expect((await hold(1)).statusCode).toBe(409);
      }
    });

    it('but never more, and not of seats, which are sold one by one', async () => {
      const refused = async (sectionId: string, places: number) =>
        (await send('POST', '', eventFor(theatre, { sectionLimits: [{ sectionId, places }] })))
          .code;
      expect(await refused(floor(), 301)).toBe('event.limit_too_high');
      expect(await refused(theatre.sections[0]!.id, 5)).toBe('event.limit_not_standing');
    });

    it('and a draft can go back to all of them', async () => {
      const { id } = await createSeries(1, { sectionLimits: [{ sectionId: floor(), places: 20 }] });
      expect(
        (await send('PUT', `/${id}`, eventFor(theatre, { startsAt: saturday(0) }))).body
          .sectionLimits,
      ).toEqual([]);
      expect(await ownerQuery('select capacity from events where id = $1', [id])).toEqual([
        { capacity: null },
      ]);
    });
  });

  describe('has a pass for all dates', () => {
    it('that is no date of it, and keeps its own prices when they change', async () => {
      const ground = (
        await organizer.api('POST', '/v1/venues', standingClub(5_000))
      ).json<VenueResponse>();
      const section = ground.sections[0]!.id;
      const priced = (priceMinor: number) => [
        { name: 'Ground', priceMinor, currency: 'INR', sectionIds: [section] },
      ];
      const night = (n: number, time: string) =>
        new Date(Date.parse(`2030-10-01T${time}:00+05:30`) + n * 86_400_000).toISOString();
      const moreDates = Array.from({ length: 9 }, (_, i) => ({
        startsAt: night(i + 1, '19:00'),
        endsAt: night(i + 1, '23:00'),
      }));
      const first = (
        await send('POST', '', {
          venueId: ground.id,
          name: 'Garba Nights',
          startsAt: night(0, '19:00'),
          endsAt: night(0, '23:00'),
          moreDates,
          ticketTypes: priced(50_000),
          sectionLimits: [{ sectionId: section, places: 4_700 }],
        })
      ).body;
      const pass = await send('POST', '', {
        venueId: ground.id,
        name: 'All ten nights',
        passFor: first.id,
        startsAt: night(0, '19:00'),
        endsAt: night(9, '23:00'),
        ticketTypes: priced(300_000),
        sectionLimits: [{ sectionId: section, places: 300 }],
      });
      expect(pass).toMatchObject({ http: 201, body: { seriesId: first.id, isPass: true } });
      await send('POST', `/${first.id}/publish?dates=coming`);
      expect((await read(pass.body.id)).status).toBe('draft');
      await send('PUT', `/${first.id}/description?dates=coming`, { description: 'Ten nights.' });
      expect((await read(pass.body.id)).description).toBeNull();
      expect((await datesOf(first.id)).filter(({ isPass }) => !isPass)).toHaveLength(10);
      expect((await send('POST', `/${pass.body.id}/publish`)).http).toBe(200);
    });

    it('that is no date, so nothing is asked of it for all of them', async () => {
      const first = await createSeries(2);
      const pass = (
        await send(
          'POST',
          '',
          eventFor(theatre, { name: 'Both', startsAt: saturday(0, '10:00'), passFor: first.id }),
        )
      ).body;
      for (const [method, path, body] of [
        [
          'PUT',
          `/${pass.id}${all}`,
          eventFor(theatre, { name: 'Both', startsAt: saturday(0, '10:00') }),
        ],
        ['POST', `/${pass.id}/publish${all}`, {}],
      ] as const) {
        expect(await send(method, path, body)).toMatchObject({
          http: 422,
          code: 'series.pass_has_no_dates',
        });
      }
      expect(
        (await datesOf(first.id))
          .filter(({ isPass }) => !isPass)
          .map(({ name, status }) => [name, status]),
      ).toEqual([
        ['Fort Trek', 'draft'],
        ['Fort Trek', 'draft'],
      ]);
    });

    it('that never sells the places the dates sell, whichever goes on sale last', async () => {
      const ground = (
        await organizer.api('POST', '/v1/venues', standingClub(100))
      ).json<VenueResponse>();
      const section = ground.sections[0]!.id;
      const like = (places: number, more: object) => ({
        venueId: ground.id,
        name: 'Ground',
        ticketTypes: [
          { name: 'Entry', priceMinor: 50_000, currency: 'INR', sectionIds: [section] },
        ],
        sectionLimits: [{ sectionId: section, places }],
        ...more,
      });
      const [first, second] = [saturday(0), saturday(1)];
      const series = (
        await send('POST', '', like(80, { startsAt: first, moreDates: [{ startsAt: second }] }))
      ).body;
      const pass = async (places: number) =>
        (await send('POST', '', like(places, { passFor: series.id, startsAt: first }))).body.id;
      const [fits, tooBig] = [await pass(20), await pass(21)];
      await send('POST', `/${series.id}/publish`);
      expect(await send('POST', `/${tooBig}/publish`)).toMatchObject({
        http: 422,
        code: 'series.pass_too_big',
      });
      expect((await send('POST', `/${fits}/publish`)).http).toBe(200);
      // And a date that would sell more than the pass leaves over
      const later = (await datesOf(series.id)).find(({ startsAt }) => startsAt === second);
      await send('PUT', `/${later!.id}`, like(81, { startsAt: second }));
      expect(await send('POST', `/${later!.id}/publish`)).toMatchObject({
        http: 422,
        code: 'series.pass_too_big',
      });
      await send('PUT', `/${later!.id}`, like(80, { startsAt: second }));
      expect((await send('POST', `/${later!.id}/publish`)).http).toBe(200);
      const buckets = await ownerQuery<{ places: string }>(
        'select sum(capacity) as places from ga_buckets where event_id = any($1)',
        [[fits, later!.id]],
      );
      expect(Number(buckets[0]!.places)).toBe(100);
    });

    it('only when there are dates', async () => {
      const { id } = (await send('POST', '', eventFor(theatre, { startsAt: saturday(0) }))).body;
      expect(
        await send('POST', '', eventFor(theatre, { startsAt: saturday(0), passFor: id })),
      ).toMatchObject({ http: 422, code: 'series.pass_without_dates' });
      const first = await createSeries(2);
      const pass = (
        await send('POST', '', eventFor(theatre, { startsAt: saturday(0), passFor: first.id }))
      ).body;
      expect(
        await send('POST', `/${pass.id}/dates`, { dates: [{ startsAt: saturday(1) }] }),
      ).toMatchObject({ http: 422, code: 'series.pass_has_no_dates' });
    });
  });

  describe('is read by its organizer', () => {
    let by: Organizer;
    let first: Setup;
    let alone: string;
    let pass: string;
    const listOf = async (path: string) => {
      const answer = await by.api('GET', `/v1/events${path}`);
      expect(answer.statusCode).toBe(200);
      return answer.json<Json<ShowList>>();
    };
    const rows = async (path: string) =>
      (await listOf(path)).shows.map(({ id, dates }) => ({ id, dates }));

    beforeAll(async () => {
      by = await createOrganizer(t, 'reads-series');
      const club = (await by.api('POST', '/v1/venues', standingClub(10))).json<VenueResponse>();
      const make = async (more: Record<string, unknown>) => {
        const made = await send(
          'POST',
          '',
          {
            venueId: club.id,
            ticketTypes: [
              {
                name: 'Entry',
                priceMinor: 50_000,
                currency: 'INR',
                sectionIds: [club.sections[0]!.id],
              },
            ],
            ...more,
          },
          by,
        );
        if (made.http !== 201) {
          throw new Error(`Not made: ${JSON.stringify(made.body)}`);
        }
        return made.body;
      };
      const sells = (places: number) => ({
        sectionLimits: [{ sectionId: club.sections[0]!.id, places }],
      });
      first = await make({
        ...sells(8),
        name: 'Often',
        startsAt: saturday(0),
        moreDates: [{ startsAt: saturday(1) }, { startsAt: saturday(2) }],
      });
      alone = (await make({ name: 'Once', startsAt: saturday(1, '10:00') })).id;
      pass = (
        await make({
          ...sells(2),
          name: 'All of them',
          passFor: first.id,
          startsAt: saturday(0, '19:00'),
        })
      ).id;
      for (const path of [
        `/${first.id}/publish?dates=coming`,
        `/${alone}/publish`,
        `/${pass}/publish`,
      ]) {
        await send('POST', path, {}, by);
      }
      await send(
        'POST',
        `/${first.id}/dates`,
        { dates: [{ startsAt: saturday(4) }, { startsAt: saturday(3) }] },
        by,
      );
      for (const { id } of (await listOf(`/${first.id}/dates`)).shows.slice(1, 3)) {
        await by.api('POST', `/v1/events/${id}/holds`, {
          seatIds: [],
          generalAdmission: [{ sectionId: club.sections[0]!.id, quantity: 2 }],
        });
      }
    });

    it('date by date, as software that knows no series reads them', async () => {
      const { shows } = await listOf('?when=upcoming');
      expect(shows).toHaveLength(5);
      expect(shows.map(({ dates, capacity }) => [dates, capacity])).toEqual([
        [1, 2],
        [1, 8],
        [1, 10],
        [1, 8],
        [1, 8],
      ]);
      expect(shows.filter(({ seriesId }) => seriesId === first.id)).toHaveLength(4);
    });

    it('as one row, with the places of all its dates that are on this list', async () => {
      const { shows } = await listOf('?when=upcoming&group=series');
      expect(
        shows.map(({ id, dates, capacity, held, available, isPass }) => ({
          id,
          dates,
          capacity,
          held,
          available,
          isPass,
        })),
      ).toEqual([
        { id: pass, dates: 1, capacity: 2, held: 0, available: 2, isPass: true },
        { id: first.id, dates: 3, capacity: 24, held: 4, available: 20, isPass: false },
        { id: alone, dates: 1, capacity: 10, held: 0, available: 10, isPass: false },
      ]);
      const drafts = await listOf('?when=draft&group=series');
      expect(drafts.shows.map(({ name, startsAt, dates }) => ({ name, startsAt, dates }))).toEqual([
        { name: 'Often', startsAt: saturday(3), dates: 2 },
      ]);
    });

    it('and page by page it is there once', async () => {
      const seen: { id: string; dates: number }[] = [];
      let cursor: string | null = null;
      do {
        const page: Json<ShowList> = await listOf(
          `?when=upcoming&group=series&limit=1${cursor === null ? '' : `&cursor=${cursor}`}`,
        );
        seen.push(...page.shows.map(({ id, dates }) => ({ id, dates })));
        cursor = page.nextCursor;
      } while (cursor !== null);
      expect(seen).toEqual(await rows('?when=upcoming&group=series'));
    });

    it('with all its dates, the pass and the drafts too, from any of them', async () => {
      const dates = await listOf(`/${pass}/dates`);
      expect(dates.shows.map(({ startsAt, status, isPass }) => [startsAt, status, isPass])).toEqual(
        [
          [saturday(0, '19:00'), 'on_sale', true],
          [saturday(0), 'on_sale', false],
          [saturday(1), 'on_sale', false],
          [saturday(2), 'on_sale', false],
          [saturday(3), 'draft', false],
          [saturday(4), 'draft', false],
        ],
      );
      expect(await rows(`/${alone}/dates`)).toEqual([{ id: alone, dates: 1 }]);
      expect((await organizer.api('GET', `/v1/events/${first.id}/dates`)).statusCode).toBe(404);
    });

    it('as one row that counts only the dates that go ahead, and is still there when none does', async () => {
      const own = await createOrganizer(t, 'calls-off');
      const club = (await own.api('POST', '/v1/venues', standingClub(10))).json<VenueResponse>();
      const { id } = (
        await send(
          'POST',
          '',
          {
            venueId: club.id,
            name: 'Often',
            startsAt: saturday(0),
            moreDates: [{ startsAt: saturday(1) }, { startsAt: saturday(2) }],
            ticketTypes: [
              { name: 'Entry', priceMinor: 0, currency: 'INR', sectionIds: [club.sections[0]!.id] },
            ],
          },
          own,
        )
      ).body;
      await send('POST', `/${id}/publish?dates=coming`, {}, own);
      const list = async (path: string) =>
        (await own.api('GET', `/v1/events${path}`)).json<Json<ShowList>>().shows;
      const row = async () =>
        (await list('?when=upcoming&group=series')).map((show) => [
          show.id,
          show.dates,
          show.capacity,
          show.cancelledAt !== null,
        ]);
      const [one, two, three] = (await list(`/${id}/dates`)).map((date) => date.id);
      const cancel = async (date: string) =>
        expect((await own.owner.request('POST', `/v1/events/${date}/cancel`)).statusCode).toBe(202);

      expect(await row()).toEqual([[one, 3, 30, false]]);
      await cancel(one!);
      expect(await row()).toEqual([[two, 2, 20, false]]);
      await cancel(two!);
      await cancel(three!);
      expect(await row()).toEqual([[one, 1, 10, true]]);
    });
  });
});
