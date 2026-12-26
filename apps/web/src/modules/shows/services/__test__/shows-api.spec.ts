import { afterEach, describe, expect, it, vi } from 'vitest';
import { toPeopleForm } from '@/modules/shows/helpers/people-form';
import {
  changeOpening,
  changePeople,
  moveShow,
  publishShow,
  saveAllAges,
  saveEnd,
} from '@/modules/shows/services/shows-api';
import { putMapBack } from '@/modules/shows/services/venues-api';

/** Refuses the change, and shows the event as `status` to whoever looks. */
const refusing = (code: string, status = 'on_sale') =>
  vi.stubGlobal(
    'fetch',
    vi.fn<(request: Request) => Promise<Response>>(async ({ method }) =>
      method === 'GET'
        ? Response.json({ status })
        : Response.json({ code, message: 'No.' }, { status: 409 }),
    ),
  );
const at = { salesOpenAt: '2030-01-02T06:30:00.000Z', waitingRoom: false };

afterEach(() => vi.unstubAllGlobals());

describe('asking again after an answer that was lost', () => {
  it('is not refused for what the first try has done', async () => {
    refusing('event.not_draft');
    await expect(publishShow('e1')).resolves.toBeUndefined();
    refusing('event.sales_opened');
    await expect(changeOpening('e1', { ...at, salesOpenAt: null })).resolves.toBeUndefined();
  });

  it('is refused when somebody has closed sales since, or buyers would be sent to a closed door', async () => {
    refusing('event.not_draft', 'closed');
    await expect(publishShow('e1')).rejects.toMatchObject({ code: 'event.not_draft' });
    refusing('event.sales_opened', 'closed');
    await expect(changeOpening('e1', { ...at, salesOpenAt: null })).rejects.toMatchObject({
      code: 'event.sales_opened',
    });
  });

  it('is refused for everything else', async () => {
    refusing('event.changed');
    await expect(publishShow('e1', 'v1')).rejects.toMatchObject({ code: 'event.changed' });
    refusing('event.sales_opened');
    await expect(changeOpening('e1', at)).rejects.toMatchObject({ code: 'event.sales_opened' });
  });
});

describe('putting a map back', () => {
  const map = { sections: [] };
  const venueWith = (placement: object | null) => {
    const asked = vi.fn<(request: Request) => Promise<Response>>(async () =>
      Response.json({ id: 'v1', stage: null, sections: [{ id: 's1', placement }] }),
    );
    vi.stubGlobal('fetch', asked);
    return () => asked.mock.calls.map(([{ method }]) => method);
  };

  it('saves it while there is none', async () => {
    const asked = venueWith(null);
    await putMapBack('v1', map);
    expect(asked()).toEqual(['GET', 'PUT']);
  });

  it('leaves the one that somebody has drawn meanwhile', async () => {
    const asked = venueWith({ x: 0, y: 0, rotation: 0 });
    await expect(putMapBack('v1', map)).rejects.toMatchObject({ code: 'map.drawn_meanwhile' });
    expect(asked()).toEqual(['GET']);
  });
});

describe('an answer given with one press, on a page that may be an hour old', () => {
  const event = {
    startsAt: '2030-01-02T12:30:00.000Z',
    endsAt: '2030-01-02T15:30:00.000Z',
    minAge: null,
    allAges: false,
    languages: ['hi'],
    terms: 'No re-entry',
  };
  const eventNow = (change: object = {}) => {
    const asked = vi.fn<(request: Request) => Promise<Response>>(async () =>
      Response.json({ ...event, ...change }),
    );
    vi.stubGlobal('fetch', asked);
    return () =>
      Promise.all(
        asked.mock.calls
          .filter(([{ method }]) => method === 'PUT')
          .map(([request]) => request.json() as Promise<object>),
      );
  };

  it('says the end of the event that was looked at', async () => {
    const sent = eventNow();
    await saveEnd('e1', event, event.endsAt);
    expect(await sent()).toEqual([{ endsAt: event.endsAt }]);
  });

  it('confirms no end of an event that has been moved meanwhile', async () => {
    const sent = eventNow({ startsAt: '2030-01-02T11:30:00.000Z' });
    await expect(saveEnd('e1', event, event.endsAt)).rejects.toMatchObject({
      code: 'event.changed',
    });
    expect(await sent()).toEqual([]);
  });

  describe('about another date', () => {
    const to = { startsAt: '2030-01-09T12:30:00.000Z', doorsAt: null };

    it('moves the event that was looked at', async () => {
      const sent = eventNow({ version: 'v7' });
      await moveShow('e1', event, to);
      expect(await sent()).toEqual([{ ...to, version: 'v7' }]);
    });

    it('moves nothing that a colleague has moved meanwhile, or that ends at another time by now', async () => {
      for (const change of [
        { startsAt: '2030-01-16T12:30:00.000Z' },
        { endsAt: '2030-01-02T17:30:00.000Z' },
      ]) {
        const sent = eventNow(change);
        await expect(moveShow('e1', event, to)).rejects.toMatchObject({ code: 'event.changed' });
        expect(await sent()).toEqual([]);
      }
    });

    it('asks again when the first try has moved it and only its answer was lost', async () => {
      const sent = eventNow({ ...to, endsAt: '2030-01-09T15:30:00.000Z', version: 'v8' });
      await moveShow('e1', event, to);
      expect(await sent()).toEqual([{ ...to, version: 'v8' }]);
    });
  });

  it('keeps the languages and terms that somebody has written meanwhile', async () => {
    const sent = eventNow();
    await saveAllAges('e1');
    expect(await sent()).toEqual([
      { minAge: null, allAges: true, languages: ['hi'], terms: 'No re-entry' },
    ]);
  });

  describe('about who is on stage', () => {
    const named = (...names: string[]) => ({
      performers: names.map((name) => ({ id: name, name, role: null, picture: null })),
      sponsors: [],
    });

    it('replaces the lists that were looked at, and nothing that comes between', async () => {
      const sent = eventNow({ ...named('Meera'), version: 'v7' });
      await changePeople('e1', named('Meera'), toPeopleForm(named('Tara')));
      expect(await sent()).toEqual([
        {
          performers: [{ id: 'Tara', name: 'Tara', role: null, pictureId: null }],
          sponsors: [],
          version: 'v7',
        },
      ]);
    });

    it('does not undo what somebody else has saved meanwhile', async () => {
      const sent = eventNow({ ...named('Meera', 'Arjun Rao'), version: 'v8' });
      await expect(
        changePeople('e1', named('Meera'), toPeopleForm(named('Tara'))),
      ).rejects.toMatchObject({
        code: 'event.changed',
        message: expect.stringMatching(/^Somebody has changed this event meanwhile\./),
      });
      expect(await sent()).toEqual([]);
    });

    it('is done when the first try has saved it and only its answer was lost', async () => {
      const sent = eventNow({ ...named('Tara'), version: 'v8' });
      await changePeople('e1', named('Meera'), toPeopleForm(named('Tara')));
      expect(await sent()).toEqual([]);
    });

    it('is still said to all coming dates when this one names them already', async () => {
      const sent = eventNow({ ...named('Tara'), version: 'v8' });
      await changePeople('e1', named('Tara'), toPeopleForm(named('Tara')), 'coming');
      expect(await sent()).toMatchObject([{ version: 'v8' }]);
    });
  });

  it('takes back no age that somebody has given meanwhile', async () => {
    const sent = eventNow({ minAge: 18 });
    await expect(saveAllAges('e1')).rejects.toMatchObject({ code: 'event.changed' });
    expect(await sent()).toEqual([]);
  });
});
